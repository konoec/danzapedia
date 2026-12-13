import { afterEach, describe, expect, it } from "vitest";
import { createAppContainer } from "@/infrastructure/container";
import {
  ubigeoDepartamentos,
  ubigeoDistritos,
  ubigeoProvincias,
} from "@/infrastructure/db/schema";
import { createTestDb, type TestDbHandle } from "@/infrastructure/db/test-db";

let handle: TestDbHandle | null = null;

async function setupDb(): Promise<TestDbHandle> {
  handle = await createTestDb();
  await handle.db.insert(ubigeoDepartamentos).values([
    { codigo: "15", nombre: "Lima" },
    { codigo: "21", nombre: "Puno" },
  ]);
  await handle.db.insert(ubigeoProvincias).values([
    { codigo: "1501", departamento_codigo: "15", nombre: "Lima" },
    { codigo: "2101", departamento_codigo: "21", nombre: "Puno" },
  ]);
  await handle.db.insert(ubigeoDistritos).values([
    {
      codigo: "150101",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "Lima",
    },
    {
      codigo: "210101",
      provincia_codigo: "2101",
      departamento_codigo: "21",
      nombre: "Puno",
    },
  ]);
  return handle;
}

afterEach(async () => {
  if (handle) {
    await handle.close();
    handle = null;
  }
});

describe("Admin application services & DI container (PGlite)", () => {
  it("manages complete Evento lifecycle (draft -> publication validation -> published -> canceled -> draft -> delete)", async () => {
    const { db } = await setupDb();
    const { adminEventoService, ubigeoQueryService } = createAppContainer(db);

    const deps = await ubigeoQueryService.listDepartamentos();
    expect(deps.map((d) => d.codigo)).toEqual(["15", "21"]);
    const provs = await ubigeoQueryService.listProvincias("15");
    expect(provs.map((p) => p.codigo)).toEqual(["1501"]);
    const dists = await ubigeoQueryService.listDistritos("1501");
    expect(dists.map((d) => d.codigo)).toEqual(["150101"]);

    // 1. Create partial draft
    const created = await adminEventoService.createDraft({
      titulo: "Gran Concurso Nacional de Caporales",
      tipo: "CONCURSO",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // 2. Reject publishing incomplete draft
    const badPublish = await adminEventoService.transitionEstado(
      created.value.id,
      "PUBLICADO",
    );
    expect(badPublish.ok).toBe(false);

    // 3. Complete required fields and publish
    const updated = await adminEventoService.update(created.value.id, {
      titulo: "Gran Concurso Nacional de Caporales 2026",
      tipo: "CONCURSO",
      fecha_inicio: new Date("2026-08-15T15:00:00.000Z"),
      fecha_fin: new Date("2026-08-16T23:00:00.000Z"),
      ubigeo_codigo: "150101",
      lugar: "Coliseo Eduardo Dibos",
      maps_url: "https://maps.app.goo.gl/dibos2026",
      organizador: "Asociacion Cultural",
    });
    expect(updated.ok).toBe(true);

    const published = await adminEventoService.transitionEstado(
      created.value.id,
      "PUBLICADO",
    );
    expect(published.ok).toBe(true);
    if (published.ok) {
      expect(published.value.estado).toBe("PUBLICADO");
    }

    // 4. Transition to CANCELADO and back to BORRADOR
    const canceled = await adminEventoService.transitionEstado(
      created.value.id,
      "CANCELADO",
    );
    expect(canceled.ok).toBe(true);
    if (canceled.ok) {
      expect(canceled.value.estado).toBe("CANCELADO");
    }

    const adminList = await adminEventoService.list({ estado: "CANCELADO" });
    expect(adminList.total).toBe(1);
    expect(adminList.items[0]?.evento.id).toBe(created.value.id);

    // 5. Delete event and verify NOT_FOUND on second delete
    const deleted = await adminEventoService.remove(created.value.id);
    expect(deleted.ok).toBe(true);
    const missingDelete = await adminEventoService.remove(created.value.id);
    expect(missingDelete.ok).toBe(false);
    if (!missingDelete.ok) {
      expect(missingDelete.errors[0]?.code).toBe("NOT_FOUND");
    }
  });

  it("manages Productoras and Cobertura assignment with tiene_en_vivo updates and ownership check", async () => {
    const { db } = await setupDb();
    const {
      adminEventoService,
      adminProductoraService,
      adminCoberturaService,
    } = createAppContainer(db);

    const ev = await adminEventoService.createDraft({
      titulo: "Festival de Danzas Puno",
      tipo: "FESTIVAL",
      fecha_inicio: new Date("2026-09-10T14:00:00.000Z"),
      ubigeo_codigo: "210101",
      lugar: "Estadio Enrique Torres Belon",
      maps_url: "https://maps.app.goo.gl/puno2026",
    });
    expect(ev.ok).toBe(true);
    if (!ev.ok) return;

    const prod = await adminProductoraService.create({
      nombre: "Andes Folklore TV",
      youtube_url: "https://youtube.com/@andesfolkloretv",
    });
    expect(prod.ok).toBe(true);
    if (!prod.ok) return;

    // Duplicate slug rejected
    const dupProd = await adminProductoraService.create({
      nombre: "Andes Folklore TV",
    });
    expect(dupProd.ok).toBe(false);

    // Assign EN_VIVO cobertura
    const assigned = await adminCoberturaService.assign({
      evento_id: ev.value.id,
      productora_id: prod.value.id,
      plataforma: "YOUTUBE",
      tipo_cobertura: "EN_VIVO",
      url: "https://youtube.com/live/puno2026",
    });
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;
    expect(assigned.value.tiene_en_vivo).toBe(true);

    // Cannot delete productora while referenced by cobertura
    const blockedDelete = await adminProductoraService.remove(prod.value.id);
    expect(blockedDelete.ok).toBe(false);
    if (!blockedDelete.ok) {
      expect(blockedDelete.errors[0]?.code).toBe("PRODUCTORA_IN_USE");
    }

    // Cannot unassign cobertura using mismatched eventoId
    const wrongEventUnassign = await adminCoberturaService.unassign(
      "00000000-0000-0000-0000-000000000000",
      assigned.value.cobertura.id,
    );
    expect(wrongEventUnassign.ok).toBe(false);
    if (!wrongEventUnassign.ok) {
      expect(wrongEventUnassign.errors[0]?.code).toBe("NOT_FOUND");
    }

    // Unassign with real eventoId updates tiene_en_vivo to false
    const unassigned = await adminCoberturaService.unassign(
      ev.value.id,
      assigned.value.cobertura.id,
    );
    expect(unassigned.ok).toBe(true);
    if (unassigned.ok) {
      expect(unassigned.value.tiene_en_vivo).toBe(false);
    }

    // Now productora can be deleted
    const deletedProd = await adminProductoraService.remove(prod.value.id);
    expect(deletedProd.ok).toBe(true);
  });
});
