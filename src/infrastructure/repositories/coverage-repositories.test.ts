import { afterEach, describe, expect, it } from "vitest";
import {
  eventos,
  ubigeoDepartamentos,
  ubigeoDistritos,
  ubigeoProvincias,
} from "@/infrastructure/db/schema";
import { createTestDb, type TestDbHandle } from "@/infrastructure/db/test-db";
import { DrizzleCoberturaRepository } from "./cobertura-repository";
import { DrizzleProductoraRepository } from "./productora-repository";

let handle: TestDbHandle | null = null;

async function setupWithLimaUbigeo(): Promise<TestDbHandle> {
  handle = await createTestDb();
  await handle.db
    .insert(ubigeoDepartamentos)
    .values({ codigo: "15", nombre: "LIMA" });
  await handle.db.insert(ubigeoProvincias).values({
    codigo: "1501",
    departamento_codigo: "15",
    nombre: "LIMA",
  });
  await handle.db.insert(ubigeoDistritos).values({
    codigo: "150101",
    provincia_codigo: "1501",
    departamento_codigo: "15",
    nombre: "LIMA",
  });
  return handle;
}

afterEach(async () => {
  if (handle) {
    await handle.close();
    handle = null;
  }
});

describe("DrizzleProductoraRepository & DrizzleCoberturaRepository (PGlite)", () => {
  it("supports Productora CRUD, domain validation, and duplicate slug rejection", async () => {
    const { db } = await setupWithLimaUbigeo();
    const repo = new DrizzleProductoraRepository(db);

    const invalid = await repo.create({
      nombre: "Folklore TV",
      youtube_url: "ftp://invalid.example.com",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.errors[0]?.code).toBe("INVALID_HTTP_URL");
    }

    const created = await repo.create({
      nombre: "Producciones Ñustas Perú",
      youtube_url: "https://youtube.com/@nustas",
      tiktok_url: "https://tiktok.com/@nustas",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.slug).toBe("producciones-nustas-peru");

    const duplicate = await repo.create({
      nombre: "Producciones Ñustas Perú",
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.errors[0]?.code).toBe("DUPLICATE_SLUG");
    }

    const updated = await repo.update(created.value.id, {
      nombre: "Ñustas Folklore HD",
      slug: "nustas-folklore-hd",
      instagram_url: "https://instagram.com/nustashd",
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.value.slug).toBe("nustas-folklore-hd");
    expect(updated.value.instagram_url).toBe("https://instagram.com/nustashd");
    expect(updated.value.youtube_url).toBeNull();

    expect(await repo.findBySlug("nustas-folklore-hd")).toEqual(updated.value);
    expect(await repo.listAll()).toHaveLength(1);

    const deleted = await repo.delete(created.value.id);
    expect(deleted.ok).toBe(true);
    expect(await repo.findById(created.value.id)).toBeNull();
  });

  it("enforces 4-key cobertura uniqueness, computes tiene_en_vivo, and prevents deleting in-use productora", async () => {
    const { db } = await setupWithLimaUbigeo();
    const productoraRepo = new DrizzleProductoraRepository(db);
    const coberturaRepo = new DrizzleCoberturaRepository(db);

    const pRes = await productoraRepo.create({ nombre: "Danza Live" });
    expect(pRes.ok).toBe(true);
    if (!pRes.ok) return;

    const [evento] = await db
      .insert(eventos)
      .values({
        slug: "concurso-nacional-huaylarsh",
        titulo: "Concurso Nacional de Huaylarsh",
        tipo: "CONCURSO",
        estado: "PUBLICADO",
        fecha_inicio: new Date("2026-08-15T15:00:00.000Z"),
        ubigeo_codigo: "150101",
        lugar: "Coliseo Wanka",
        maps_url: "https://maps.app.goo.gl/wanka",
      })
      .returning();

    expect(await coberturaRepo.hasEnVivo(evento!.id)).toBe(false);

    const resumen = await coberturaRepo.add({
      evento_id: evento!.id,
      productora_id: pRes.value.id,
      plataforma: "YOUTUBE",
      tipo_cobertura: "RESUMEN_VIDEOS",
      url: "https://youtube.com/watch?v=resumen1",
    });
    expect(resumen.ok).toBe(true);
    expect(await coberturaRepo.hasEnVivo(evento!.id)).toBe(false);

    // Same evento + productora + plataforma with EN_VIVO succeeds and flips hasEnVivo -> true
    const enVivo = await coberturaRepo.add({
      evento_id: evento!.id,
      productora_id: pRes.value.id,
      plataforma: "YOUTUBE",
      tipo_cobertura: "EN_VIVO",
      url: "https://youtube.com/live/envivo1",
    });
    expect(enVivo.ok).toBe(true);
    expect(await coberturaRepo.hasEnVivo(evento!.id)).toBe(true);

    // Exact 4-key duplicate fails with domain error
    const dup = await coberturaRepo.add({
      evento_id: evento!.id,
      productora_id: pRes.value.id,
      plataforma: "YOUTUBE",
      tipo_cobertura: "EN_VIVO",
      url: "https://youtube.com/live/otro",
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.errors[0]?.code).toBe("DUPLICATE_COBERTURA");
    }

    // Cannot delete productora while referenced
    const deleteBlocked = await productoraRepo.delete(pRes.value.id);
    expect(deleteBlocked.ok).toBe(false);
    if (!deleteBlocked.ok) {
      expect(deleteBlocked.errors[0]?.code).toBe("PRODUCTORA_IN_USE");
    }

    const byEvento = await coberturaRepo.listByEventoId(evento!.id);
    expect(byEvento).toHaveLength(2);
    expect(byEvento[0]?.cobertura.tipo_cobertura).toBe("EN_VIVO");
    expect(byEvento[0]?.productora.nombre).toBe("Danza Live");

    // Removing EN_VIVO flips hasEnVivo back to false
    if (enVivo.ok) {
      expect(await coberturaRepo.remove(enVivo.value.id)).toBe(true);
      expect(await coberturaRepo.hasEnVivo(evento!.id)).toBe(false);
    }
  });

  it("builds public productora profile separating upcoming and past events and excluding BORRADOR", async () => {
    const { db } = await setupWithLimaUbigeo();
    const productoraRepo = new DrizzleProductoraRepository(db);
    const coberturaRepo = new DrizzleCoberturaRepository(db);

    const pRes = await productoraRepo.create({
      nombre: "Andes Stream",
      facebook_url: "https://facebook.com/andesstream",
    });
    expect(pRes.ok).toBe(true);
    if (!pRes.ok) return;

    const insertedEvents = await db
      .insert(eventos)
      .values([
        {
          slug: "evento-pasado",
          titulo: "Festival Pasado",
          tipo: "FESTIVAL",
          estado: "PUBLICADO",
          fecha_inicio: new Date("2026-05-01T15:00:00.000Z"),
          ubigeo_codigo: "150101",
          lugar: "Plaza de Armas",
          maps_url: "https://maps.app.goo.gl/pasado",
        },
        {
          slug: "evento-proximo",
          titulo: "Concurso Próximo",
          tipo: "CONCURSO",
          estado: "PUBLICADO",
          fecha_inicio: new Date("2026-07-10T15:00:00.000Z"),
          ubigeo_codigo: "150101",
          lugar: "Coliseo",
          maps_url: "https://maps.app.goo.gl/proximo",
        },
        {
          slug: "evento-cancelado",
          titulo: "Concurso Cancelado",
          tipo: "CONCURSO",
          estado: "CANCELADO",
          fecha_inicio: new Date("2026-07-20T15:00:00.000Z"),
          ubigeo_codigo: "150101",
          lugar: "Estadio",
          maps_url: "https://maps.app.goo.gl/cancelado",
        },
        {
          slug: "evento-borrador",
          titulo: "Borrador Secreto",
          tipo: "CONCURSO",
          estado: "BORRADOR",
          fecha_inicio: new Date("2026-08-01T15:00:00.000Z"),
          ubigeo_codigo: "150101",
          lugar: "Secreto",
          maps_url: "https://maps.app.goo.gl/secreto",
        },
      ])
      .returning();

    for (const ev of insertedEvents) {
      await coberturaRepo.add({
        evento_id: ev.id,
        productora_id: pRes.value.id,
        plataforma: "FACEBOOK",
        tipo_cobertura: ev.slug === "evento-proximo" ? "EN_VIVO" : "RESUMEN_VIDEOS",
        url: `https://facebook.com/andesstream/${ev.slug}`,
      });
    }

    const now = new Date("2026-06-15T15:00:00.000Z");
    const profile = await productoraRepo.getPublicProfileBySlug(
      "andes-stream",
      now,
    );

    expect(profile).not.toBeNull();
    expect(profile?.proximos_eventos.map((item) => item.evento.slug)).toEqual([
      "evento-proximo",
      "evento-cancelado",
    ]);
    expect(profile?.proximos_eventos[0]?.tiene_en_vivo).toBe(true);
    expect(profile?.proximos_eventos[1]?.tiene_en_vivo).toBe(false);
    expect(profile?.eventos_pasados.map((item) => item.evento.slug)).toEqual([
      "evento-pasado",
    ]);
  });
});
