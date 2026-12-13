import { afterEach, describe, expect, it } from "vitest";
import { getQuickDateRange } from "@/domain";
import {
  ubigeoDepartamentos,
  ubigeoDistritos,
  ubigeoProvincias,
} from "@/infrastructure/db/schema";
import { createTestDb, type TestDbHandle } from "@/infrastructure/db/test-db";
import { DrizzleCoberturaRepository } from "./cobertura-repository";
import { DrizzleEventoRepository } from "./evento-repository";
import { DrizzleProductoraRepository } from "./productora-repository";
import { DrizzleUbigeoRepository } from "./ubigeo-repository";

let handle: TestDbHandle | null = null;

async function setupSeededLocations(): Promise<TestDbHandle> {
  handle = await createTestDb();
  await handle.db.insert(ubigeoDepartamentos).values([
    { codigo: "08", nombre: "CUSCO" },
    { codigo: "15", nombre: "LIMA" },
    { codigo: "21", nombre: "PUNO" },
  ]);
  await handle.db.insert(ubigeoProvincias).values([
    { codigo: "0801", departamento_codigo: "08", nombre: "CUSCO" },
    { codigo: "1501", departamento_codigo: "15", nombre: "LIMA" },
    { codigo: "1505", departamento_codigo: "15", nombre: "CANETE" },
    { codigo: "2101", departamento_codigo: "21", nombre: "PUNO" },
  ]);
  await handle.db.insert(ubigeoDistritos).values([
    {
      codigo: "080101",
      provincia_codigo: "0801",
      departamento_codigo: "08",
      nombre: "CUSCO",
    },
    {
      codigo: "150101",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "LIMA",
    },
    {
      codigo: "150122",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "MIRAFLORES",
    },
    {
      codigo: "150501",
      provincia_codigo: "1505",
      departamento_codigo: "15",
      nombre: "SAN VICENTE DE CANETE",
    },
    {
      codigo: "210101",
      provincia_codigo: "2101",
      departamento_codigo: "21",
      nombre: "PUNO",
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

describe("DrizzleEventoRepository (PGlite)", () => {
  it("handles draft creation, publication integrity, state transitions, and hides BORRADOR from public detail", async () => {
    const { db } = await setupSeededLocations();
    const ubigeoRepo = new DrizzleUbigeoRepository(db);
    const eventoRepo = new DrizzleEventoRepository(db, ubigeoRepo);

    // Partial draft is allowed
    const draftRes = await eventoRepo.createDraft({
      titulo: "Concurso Nacional de Saya Caporal",
      tipo: "CONCURSO",
    });
    expect(draftRes.ok).toBe(true);
    if (!draftRes.ok) return;
    expect(draftRes.value.estado).toBe("BORRADOR");
    expect(draftRes.value.slug).toBe("concurso-nacional-de-saya-caporal");

    // Draft is visible in admin findById, hidden in findPublicBySlug
    expect(await eventoRepo.findById(draftRes.value.id)).not.toBeNull();
    expect(
      await eventoRepo.findPublicBySlug("concurso-nacional-de-saya-caporal"),
    ).toBeNull();

    // Cannot publish incomplete draft
    const blockedPublish = await eventoRepo.transitionEstado(
      draftRes.value.id,
      "PUBLICADO",
    );
    expect(blockedPublish.ok).toBe(false);

    // Cannot cancel directly from BORRADOR
    const blockedCancel = await eventoRepo.transitionEstado(
      draftRes.value.id,
      "CANCELADO",
    );
    expect(blockedCancel.ok).toBe(false);
    if (!blockedCancel.ok) {
      expect(blockedCancel.errors[0]?.code).toBe("INVALID_STATE_TRANSITION");
    }

    // Complete required fields and publish
    const updated = await eventoRepo.update(draftRes.value.id, {
      titulo: "Concurso Nacional de Saya Caporal",
      tipo: "CONCURSO",
      fecha_inicio: new Date("2026-07-18T19:00:00.000Z"),
      ubigeo_codigo: "210101",
      lugar: "Estadio Enrique Torres Belón",
      maps_url: "https://maps.app.goo.gl/punoestadio",
      organizador: "Federación Regional de Folklore",
    });
    expect(updated.ok).toBe(true);

    const published = await eventoRepo.transitionEstado(
      draftRes.value.id,
      "PUBLICADO",
    );
    expect(published.ok).toBe(true);
    if (!published.ok) return;
    expect(published.value.estado).toBe("PUBLICADO");

    // Cannot corrupt an already-published event by removing maps_url
    const corruptUpdate = await eventoRepo.update(draftRes.value.id, {
      titulo: "Concurso Nacional de Saya Caporal",
      tipo: "CONCURSO",
      fecha_inicio: new Date("2026-07-18T19:00:00.000Z"),
      ubigeo_codigo: "210101",
      lugar: "Estadio Enrique Torres Belón",
      maps_url: null,
    });
    expect(corruptUpdate.ok).toBe(false);

    // Public detail now resolves with full UBIGEO hierarchy
    const detail = await eventoRepo.findPublicBySlug(
      "concurso-nacional-de-saya-caporal",
    );
    expect(detail?.ubicacion?.departamento.nombre).toBe("PUNO");
    expect(detail?.ubicacion?.distrito.codigo).toBe("210101");
    expect(detail?.tiene_en_vivo).toBe(false);

    // Can transition PUBLICADO -> CANCELADO and remains publicly visible
    const cancelled = await eventoRepo.transitionEstado(
      draftRes.value.id,
      "CANCELADO",
    );
    expect(cancelled.ok).toBe(true);
    expect(
      (await eventoRepo.findPublicBySlug("concurso-nacional-de-saya-caporal"))
        ?.evento.estado,
    ).toBe("CANCELADO");

    // Cannot corrupt a CANCELADO event by stripping required publication fields
    const corruptCancelled = await eventoRepo.update(draftRes.value.id, {
      titulo: "Concurso Nacional de Saya Caporal",
      tipo: "CONCURSO",
      fecha_inicio: null,
      ubigeo_codigo: null,
      lugar: null,
      maps_url: null,
    });
    expect(corruptCancelled.ok).toBe(false);

    // Admin list sees CANCELADO and delete removes it cleanly
    const adminList = await eventoRepo.listForAdmin({ estado: "CANCELADO" });
    expect(adminList.total).toBe(1);
    expect(adminList.items[0]?.evento.id).toBe(draftRes.value.id);
    expect(await eventoRepo.delete(draftRes.value.id)).toBe(true);
    expect(await eventoRepo.findById(draftRes.value.id)).toBeNull();
  });

  it("filters public events by cascading UBIGEO, tipo, America/Lima month/range overlap, solo_en_vivo, text search, and pagination", async () => {
    const { db } = await setupSeededLocations();
    const ubigeoRepo = new DrizzleUbigeoRepository(db);
    const eventoRepo = new DrizzleEventoRepository(db, ubigeoRepo);
    const productoraRepo = new DrizzleProductoraRepository(db);
    const coberturaRepo = new DrizzleCoberturaRepository(db);

    const prod = await productoraRepo.create({ nombre: "Perú Folklórico TV" });
    expect(prod.ok).toBe(true);
    if (!prod.ok) return;

    async function createPublished(
      input: Parameters<typeof eventoRepo.createDraft>[0],
      estado: "PUBLICADO" | "CANCELADO" | "BORRADOR" = "PUBLICADO",
    ): Promise<string> {
      const created = await eventoRepo.createDraft(input);
      if (!created.ok) {
        throw new Error(JSON.stringify(created.errors));
      }
      if (estado === "PUBLICADO" || estado === "CANCELADO") {
        const pub = await eventoRepo.transitionEstado(
          created.value.id,
          "PUBLICADO",
        );
        if (!pub.ok) {
          throw new Error(JSON.stringify(pub.errors));
        }
      }
      if (estado === "CANCELADO") {
        const canc = await eventoRepo.transitionEstado(
          created.value.id,
          "CANCELADO",
        );
        if (!canc.ok) {
          throw new Error(JSON.stringify(canc.errors));
        }
      }
      return created.value.id;
    }

    // 1. Multi-day festival starting June 30 Lima (July 1 01:00 UTC!) through July 2 Lima
    const multiDayId = await createPublished({
      slug: "festidanza-miraflores",
      titulo: "Festidanza de Invierno",
      tipo: "FESTIVAL",
      fecha_inicio: new Date("2026-07-01T01:00:00.000Z"), // 2026-06-30 20:00 America/Lima
      fecha_fin: new Date("2026-07-03T02:00:00.000Z"), // 2026-07-02 21:00 America/Lima
      ubigeo_codigo: "150122", // Lima / Lima / Miraflores
      lugar: "Parque Kennedy",
      maps_url: "https://maps.app.goo.gl/kennedy",
      organizador: "Asociación Cultural Andina",
    });

    // 2. Single-day contest in Lima province (Cañete) on July 12 Lima, with EN_VIVO
    const caneteId = await createPublished({
      slug: "concurso-negroide-canete",
      titulo: "Concurso de Festejo y Zapateo",
      tipo: "CONCURSO",
      fecha_inicio: new Date("2026-07-12T16:00:00.000Z"), // 2026-07-12 11:00 Lima
      ubigeo_codigo: "150501", // Lima / Cañete / San Vicente
      lugar: "Coliseo Lolo Fernández",
      maps_url: "https://maps.app.goo.gl/canete",
      organizador: "Colectivo Afroperuano",
    });

    // 3. Cancelled contest in Cusco on July 20 Lima, only RESUMEN_VIDEOS
    const cuscoId = await createPublished(
      {
        slug: "concurso-cusco-cancelado",
        titulo: "Concurso Qoyllur Rit'i",
        tipo: "CONCURSO",
        fecha_inicio: new Date("2026-07-20T15:00:00.000Z"),
        ubigeo_codigo: "080101",
        lugar: "Plaza de Armas Cusco",
        maps_url: "https://maps.app.goo.gl/cusco",
        organizador: "Asociación Cusqueña",
      },
      "CANCELADO",
    );

    // 4. Past event in May 2026 (Lima)
    await createPublished({
      slug: "concurso-mayo-pasado",
      titulo: "Concurso Pasado de Mayo",
      tipo: "CONCURSO",
      fecha_inicio: new Date("2026-05-10T15:00:00.000Z"),
      ubigeo_codigo: "150101",
      lugar: "Coliseo Dibós",
      maps_url: "https://maps.app.goo.gl/dibos",
      organizador: "Liga Limeña",
    });

    // 5. Draft in July (must NEVER appear publicly)
    await createPublished(
      {
        slug: "borrador-julio",
        titulo: "Borrador Festejo",
        tipo: "CONCURSO",
        fecha_inicio: new Date("2026-07-15T15:00:00.000Z"),
        ubigeo_codigo: "150101",
        lugar: "Privado",
        maps_url: "https://maps.app.goo.gl/privado",
      },
      "BORRADOR",
    );

    await coberturaRepo.add({
      evento_id: caneteId,
      productora_id: prod.value.id,
      plataforma: "YOUTUBE",
      tipo_cobertura: "EN_VIVO",
      url: "https://youtube.com/live/canete",
    });
    await coberturaRepo.add({
      evento_id: cuscoId,
      productora_id: prod.value.id,
      plataforma: "TIKTOK",
      tipo_cobertura: "RESUMEN_VIDEOS",
      url: "https://tiktok.com/@peru/cusco",
    });

    const now = new Date("2026-07-02T15:00:00.000Z"); // 2026-07-02 10:00 Lima

    // Default upcoming query hides past May event and hidden BORRADOR, includes ongoing multi-day + CANCELADO
    const upcoming = await eventoRepo.listPublic({ now });
    expect(upcoming.ok).toBe(true);
    if (!upcoming.ok) return;
    expect(upcoming.value.items.map((item) => item.evento.slug)).toEqual([
      "festidanza-miraflores",
      "concurso-negroide-canete",
      "concurso-cusco-cancelado",
    ]);
    expect(upcoming.value.items[1]?.tiene_en_vivo).toBe(true);
    expect(upcoming.value.items[2]?.tiene_en_vivo).toBe(false);

    // Month filter 2026-06 (America/Lima) catches festidanza starting June 30 20:00 Lima even though UTC is July 1!
    const june = await eventoRepo.listPublic({ mes: "2026-06" });
    expect(june.ok).toBe(true);
    if (!june.ok) return;
    expect(june.value.items.map((item) => item.evento.id)).toEqual([multiDayId]);

    // Month filter 2026-07 also catches multi-day festidanza overlapping into July 2 (without duplicating)
    const july = await eventoRepo.listPublic({ mes: "2026-07" });
    expect(july.ok).toBe(true);
    if (!july.ok) return;
    expect(july.value.items.map((item) => item.evento.slug)).toEqual([
      "festidanza-miraflores",
      "concurso-negroide-canete",
      "concurso-cusco-cancelado",
    ]);

    // Past month 2026-05 is browsable explicitly
    const may = await eventoRepo.listPublic({ mes: "2026-05" });
    expect(may.ok).toBe(true);
    if (!may.ok) return;
    expect(may.value.items.map((item) => item.evento.slug)).toEqual([
      "concurso-mayo-pasado",
    ]);

    // Invalid mes returns domain error
    const badMonth = await eventoRepo.listPublic({ mes: "2026-13" });
    expect(badMonth.ok).toBe(false);

    // Cascading UBIGEO filters: departamento 15 -> 2 upcoming; provincia 1501 -> 1; distrito 150501 -> 1
    const depLima = await eventoRepo.listPublic({
      departamento_codigo: "15",
      now,
    });
    expect(depLima.ok && depLima.value.items).toHaveLength(2);

    const provLima = await eventoRepo.listPublic({
      departamento_codigo: "15",
      provincia_codigo: "1501",
      now,
    });
    expect(provLima.ok && provLima.value.items.map((i) => i.evento.slug)).toEqual(
      ["festidanza-miraflores"],
    );

    const distCanete = await eventoRepo.listPublic({
      distrito_codigo: "150501",
      now,
    });
    expect(
      distCanete.ok && distCanete.value.items.map((i) => i.evento.slug),
    ).toEqual(["concurso-negroide-canete"]);

    // Mismatched parent/child UBIGEO filters combine with AND (return 0 instead of dropping parent)
    const mismatchedProv = await eventoRepo.listPublic({
      departamento_codigo: "08",
      provincia_codigo: "1501",
      now,
    });
    expect(mismatchedProv.ok && mismatchedProv.value.total).toBe(0);

    const mismatchedDist = await eventoRepo.listPublic({
      departamento_codigo: "08",
      distrito_codigo: "150122",
      now,
    });
    expect(mismatchedDist.ok && mismatchedDist.value.total).toBe(0);

    // Whitespace-only UBIGEO filters are ignored cleanly
    const blankUbigeo = await eventoRepo.listPublic({
      departamento_codigo: "   ",
      provincia_codigo: "",
      now,
    });
    expect(blankUbigeo.ok && blankUbigeo.value.total).toBe(3);

    // ILIKE special characters (% / _) are treated literally, not as SQL wildcards
    const wildcardQuery = await eventoRepo.listPublic({
      query: "%",
      now,
    });
    expect(wildcardQuery.ok && wildcardQuery.value.total).toBe(0);

    // solo_en_vivo + tipo + text search (matches organizador / lugar / titulo)
    const liveOnly = await eventoRepo.listPublic({
      solo_en_vivo: true,
      now,
    });
    expect(liveOnly.ok && liveOnly.value.items.map((i) => i.evento.id)).toEqual([
      caneteId,
    ]);

    const byOrganizer = await eventoRepo.listPublic({
      query: "afroperuano",
      now,
    });
    expect(
      byOrganizer.ok && byOrganizer.value.items.map((i) => i.evento.id),
    ).toEqual([caneteId]);

    const byPlace = await eventoRepo.listPublic({
      query: "kennedy",
      now,
    });
    expect(byPlace.ok && byPlace.value.items.map((i) => i.evento.id)).toEqual([
      multiDayId,
    ]);

    // Quick preset HOY (July 2 Lima) catches ongoing multi-day festival
    const todayRange = getQuickDateRange("HOY", now);
    const today = await eventoRepo.listPublic({ dateRange: todayRange });
    expect(today.ok && today.value.items.map((i) => i.evento.id)).toEqual([
      multiDayId,
    ]);

    // Pagination (page_size = 2)
    const page1 = await eventoRepo.listPublic({
      now,
      page: 1,
      page_size: 2,
    });
    const page2 = await eventoRepo.listPublic({
      now,
      page: 2,
      page_size: 2,
    });
    expect(page1.ok && page1.value.total).toBe(3);
    expect(page1.ok && page1.value.total_pages).toBe(2);
    expect(page1.ok && page1.value.items).toHaveLength(2);
    expect(page2.ok && page2.value.items).toHaveLength(1);
    expect(page2.ok && page2.value.items[0]?.evento.slug).toBe(
      "concurso-cusco-cancelado",
    );
  });
});
