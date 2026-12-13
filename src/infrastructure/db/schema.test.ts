import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import {
  coberturasEvento,
  eventos,
  productoras,
  ubigeoDepartamentos,
  ubigeoDistritos,
  ubigeoProvincias,
} from "./schema";
import { createTestDb, type TestDbHandle } from "./test-db";

let handle: TestDbHandle | null = null;

async function setupDb(): Promise<TestDbHandle> {
  handle = await createTestDb();
  return handle;
}

afterEach(async () => {
  if (handle) {
    await handle.close();
    handle = null;
  }
});

describe("PostgreSQL schema & SQL constraints (PGlite)", () => {
  it("enforces UBIGEO hierarchical foreign keys and prefix checks", async () => {
    const { db } = await setupDb();

    await db.insert(ubigeoDepartamentos).values([
      { codigo: "15", nombre: "Lima" },
      { codigo: "08", nombre: "Cusco" },
    ]);
    await db.insert(ubigeoProvincias).values([
      { codigo: "1501", departamento_codigo: "15", nombre: "Lima" },
      { codigo: "0801", departamento_codigo: "08", nombre: "Cusco" },
    ]);
    await db.insert(ubigeoDistritos).values({
      codigo: "150101",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "Lima",
    });

    // Rejects province whose code prefix does not match its department
    await expect(
      db.insert(ubigeoProvincias).values({
        codigo: "0802",
        departamento_codigo: "15",
        nombre: "Mismatched Province",
      }),
    ).rejects.toThrow();

    // Rejects district whose department does not match its province's department
    await expect(
      db.insert(ubigeoDistritos).values({
        codigo: "150102",
        provincia_codigo: "1501",
        departamento_codigo: "08",
        nombre: "Mismatched District",
      }),
    ).rejects.toThrow();

    // Rejects district whose code prefix does not match its province
    await expect(
      db.insert(ubigeoDistritos).values({
        codigo: "080199",
        provincia_codigo: "1501",
        departamento_codigo: "15",
        nombre: "Bad Prefix District",
      }),
    ).rejects.toThrow();
  });

  it("allows partial BORRADOR events and enforces date, slug, FK, and PUBLICADO checks", async () => {
    const { db } = await setupDb();

    await db
      .insert(ubigeoDepartamentos)
      .values({ codigo: "15", nombre: "Lima" });
    await db.insert(ubigeoProvincias).values({
      codigo: "1501",
      departamento_codigo: "15",
      nombre: "Lima",
    });
    await db.insert(ubigeoDistritos).values({
      codigo: "150101",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "Lima",
    });

    // Partial draft succeeds
    const [draft] = await db
      .insert(eventos)
      .values({
        slug: "concurso-borrador",
        titulo: "Concurso Borrador",
        tipo: "CONCURSO",
      })
      .returning();
    expect(draft?.estado).toBe("BORRADOR");
    expect(draft?.fecha_inicio).toBeNull();

    // Duplicate slug fails
    await expect(
      db.insert(eventos).values({
        slug: "concurso-borrador",
        titulo: "Otro",
        tipo: "FESTIVAL",
      }),
    ).rejects.toThrow();

    // fecha_fin without fecha_inicio fails
    await expect(
      db.insert(eventos).values({
        slug: "sin-inicio",
        titulo: "Sin Inicio",
        tipo: "CONCURSO",
        fecha_fin: new Date("2026-07-20T00:00:00.000Z"),
      }),
    ).rejects.toThrow();

    // fecha_fin <= fecha_inicio fails
    await expect(
      db.insert(eventos).values({
        slug: "fechas-invertidas",
        titulo: "Fechas Invertidas",
        tipo: "CONCURSO",
        fecha_inicio: new Date("2026-07-20T15:00:00.000Z"),
        fecha_fin: new Date("2026-07-20T15:00:00.000Z"),
      }),
    ).rejects.toThrow();

    // PUBLICADO without required publication fields fails
    await expect(
      db.insert(eventos).values({
        slug: "publicado-incompleto",
        titulo: "Publicado Incompleto",
        tipo: "CONCURSO",
        estado: "PUBLICADO",
        fecha_inicio: new Date("2026-07-20T15:00:00.000Z"),
        ubigeo_codigo: "150101",
        lugar: "Coliseo Dibos",
        maps_url: null,
      }),
    ).rejects.toThrow();

    // CANCELADO without required publication fields also fails (publicly visible state)
    await expect(
      db.insert(eventos).values({
        slug: "cancelado-incompleto",
        titulo: "Cancelado Incompleto",
        tipo: "CONCURSO",
        estado: "CANCELADO",
        fecha_inicio: null,
        ubigeo_codigo: null,
        lugar: null,
        maps_url: null,
      }),
    ).rejects.toThrow();

    // Unknown UBIGEO FK fails
    await expect(
      db.insert(eventos).values({
        slug: "ubigeo-inexistente",
        titulo: "Ubigeo Inexistente",
        tipo: "CONCURSO",
        ubigeo_codigo: "999999",
      }),
    ).rejects.toThrow();

    // Complete PUBLICADO event succeeds
    const [published] = await db
      .insert(eventos)
      .values({
        slug: "gran-concurso-lima",
        titulo: "Gran Concurso de Marinera",
        tipo: "CONCURSO",
        estado: "PUBLICADO",
        fecha_inicio: new Date("2026-07-20T15:00:00.000Z"),
        fecha_fin: new Date("2026-07-21T23:00:00.000Z"),
        ubigeo_codigo: "150101",
        lugar: "Coliseo Eduardo Dibos",
        maps_url: "https://maps.app.goo.gl/abcdef12345",
      })
      .returning();
    expect(published?.estado).toBe("PUBLICADO");
  });

  it("enforces productora unique slug, 4-key cobertura uniqueness, and delete policies", async () => {
    const { db } = await setupDb();

    await db
      .insert(ubigeoDepartamentos)
      .values({ codigo: "15", nombre: "Lima" });
    await db.insert(ubigeoProvincias).values({
      codigo: "1501",
      departamento_codigo: "15",
      nombre: "Lima",
    });
    await db.insert(ubigeoDistritos).values({
      codigo: "150101",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "Lima",
    });

    const [evento] = await db
      .insert(eventos)
      .values({
        slug: "festival-candelaria",
        titulo: "Festival Candelaria",
        tipo: "FESTIVAL",
        estado: "PUBLICADO",
        fecha_inicio: new Date("2026-02-02T14:00:00.000Z"),
        ubigeo_codigo: "150101",
        lugar: "Estadio",
        maps_url: "https://maps.app.goo.gl/candelaria",
      })
      .returning();

    const [productora] = await db
      .insert(productoras)
      .values({
        slug: "folklore-tv",
        nombre: "Folklore TV",
        youtube_url: "https://youtube.com/@folkloretv",
      })
      .returning();

    expect(evento).toBeDefined();
    expect(productora).toBeDefined();

    // Duplicate productora slug fails
    await expect(
      db.insert(productoras).values({
        slug: "folklore-tv",
        nombre: "Otra Productora",
      }),
    ).rejects.toThrow();

    // Same evento + productora + plataforma with different tipo_cobertura is allowed
    await db.insert(coberturasEvento).values([
      {
        evento_id: evento!.id,
        productora_id: productora!.id,
        plataforma: "YOUTUBE",
        tipo_cobertura: "EN_VIVO",
        url: "https://youtube.com/live/abc",
      },
      {
        evento_id: evento!.id,
        productora_id: productora!.id,
        plataforma: "YOUTUBE",
        tipo_cobertura: "RESUMEN_VIDEOS",
        url: "https://youtube.com/watch?v=xyz",
      },
    ]);

    // Exact 4-key duplicate fails
    await expect(
      db.insert(coberturasEvento).values({
        evento_id: evento!.id,
        productora_id: productora!.id,
        plataforma: "YOUTUBE",
        tipo_cobertura: "EN_VIVO",
        url: "https://youtube.com/live/duplicate",
      }),
    ).rejects.toThrow();

    // Deleting a productora referenced by cobertura is restricted
    await expect(
      db.delete(productoras).where(eq(productoras.id, productora!.id)),
    ).rejects.toThrow();

    // Deleting the evento cascades its coberturas
    await db.delete(eventos).where(eq(eventos.id, evento!.id));
    const remainingCoberturas = await db.select().from(coberturasEvento);
    expect(remainingCoberturas).toHaveLength(0);

    // Now the unreferenced productora can be deleted
    await db.delete(productoras).where(eq(productoras.id, productora!.id));
    const remainingProductoras = await db.select().from(productoras);
    expect(remainingProductoras).toHaveLength(0);
  });
});
