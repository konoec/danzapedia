import { afterEach, describe, expect, it } from "vitest";
import { createUbigeoCatalog, validateUbigeoHierarchy } from "@/domain";
import {
  loadOfficialUbigeoDataset,
  seedUbigeo,
} from "@/infrastructure/db/seed-ubigeo";
import { createTestDb, type TestDbHandle } from "@/infrastructure/db/test-db";
import { DrizzleUbigeoRepository } from "./ubigeo-repository";

let handle: TestDbHandle | null = null;

afterEach(async () => {
  if (handle) {
    await handle.close();
    handle = null;
  }
});

describe("Official INEI UBIGEO dataset, idempotent seed, and UbigeoRepository", () => {
  it("validates 100% of the official Datos Abiertos INEI catalog against domain rules", async () => {
    const dataset = await loadOfficialUbigeoDataset();

    expect(dataset.departamentos).toHaveLength(25);
    expect(dataset.provincias).toHaveLength(196);
    expect(dataset.distritos).toHaveLength(1874);

    const catalog = createUbigeoCatalog(dataset);
    for (const distrito of dataset.distritos) {
      const validation = validateUbigeoHierarchy(
        {
          departamento_codigo: distrito.departamento_codigo,
          provincia_codigo: distrito.provincia_codigo,
          distrito_codigo: distrito.codigo,
        },
        catalog,
      );
      expect(validation.ok).toBe(true);
    }
  });

  it("seeds the complete official catalog idempotently into PGlite and serves cascading queries", async () => {
    handle = await createTestDb();
    const dataset = await loadOfficialUbigeoDataset();

    const firstSeed = await seedUbigeo(handle.db, dataset);
    expect(firstSeed).toEqual({
      departamentos: 25,
      provincias: 196,
      distritos: 1874,
    });

    // Running seed twice must succeed idempotently without duplicating rows
    const secondSeed = await seedUbigeo(handle.db, dataset);
    expect(secondSeed).toEqual({
      departamentos: 25,
      provincias: 196,
      distritos: 1874,
    });

    const repo = new DrizzleUbigeoRepository(handle.db);

    const departamentos = await repo.listDepartamentos();
    expect(departamentos).toHaveLength(25);
    expect(departamentos[0]?.nombre).toBe("AMAZONAS");
    expect(departamentos.some((d) => d.codigo === "15" && d.nombre === "LIMA")).toBe(true);

    const limaProvincias = await repo.listProvinciasByDepartamento("15");
    expect(limaProvincias).toHaveLength(10);
    expect(limaProvincias.every((p) => p.departamento_codigo === "15")).toBe(true);

    const limaDistritos = await repo.listDistritosByProvincia("1501");
    expect(limaDistritos).toHaveLength(43);
    expect(limaDistritos.every((d) => d.provincia_codigo === "1501")).toBe(true);

    const miraflores = await repo.findDistritoWithHierarchy("150122");
    expect(miraflores).toEqual({
      departamento: { codigo: "15", nombre: "LIMA" },
      provincia: { codigo: "1501", departamento_codigo: "15", nombre: "LIMA" },
      distrito: {
        codigo: "150122",
        provincia_codigo: "1501",
        departamento_codigo: "15",
        nombre: "MIRAFLORES",
      },
    });
    expect(await repo.findDistritoWithHierarchy("999999")).toBeNull();

    // Domain catalog adapter works seamlessly with pure domain validators
    const domainCatalog = await repo.loadDomainCatalog();
    expect(domainCatalog.getDistrito("210101")?.nombre).toBe("PUNO");
    expect(domainCatalog.getDepartamento("21")?.nombre).toBe("PUNO");
  });
});
