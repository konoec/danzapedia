import { describe, expect, it } from "vitest";
import { createUbigeoCatalog } from "../ubigeo/ubigeo";
import {
  EVENTO_ESTADOS,
  EVENTO_TIPOS,
  isEventoPubliclyVisible,
  isEventoVisibleInUpcoming,
  transitionEventoEstado,
  validateEventoDraft,
  validateEventoForPublication,
  type Evento,
} from "./evento";

const catalog = createUbigeoCatalog({
  departamentos: [{ codigo: "21", nombre: "Puno" }],
  provincias: [{ codigo: "2101", departamento_codigo: "21", nombre: "Puno" }],
  distritos: [
    {
      codigo: "210101",
      provincia_codigo: "2101",
      departamento_codigo: "21",
      nombre: "Puno",
    },
  ],
});

function makeValidEvento(overrides: Partial<Evento> = {}): Evento {
  return {
    id: "evt-1",
    slug: "concurso-diablada-puno-2026",
    titulo: "Concurso Regional de Diablada Puno 2026",
    tipo: "CONCURSO",
    estado: "BORRADOR",
    fecha_inicio: new Date("2026-08-22T14:00:00-05:00"),
    fecha_fin: null,
    ubigeo_codigo: "210101",
    lugar: "Estadio Enrique Torres Belón",
    maps_url: "https://maps.app.goo.gl/PunoEstadio123",
    organizador: "Federación Regional de Folklore y Cultura de Puno",
    modalidad_ingreso: "Entrada general S/ 20",
    bases_url: "https://example.org/bases-diablada-2026.pdf",
    contacto_url: "https://wa.me/51999888777",
    afiche_url: "https://cdn.example.org/afiches/diablada-2026.webp",
    descripcion: "Competencia anual de conjuntos autóctonos y trajes de luces.",
    ...overrides,
  };
}

describe("Evento domain rules (S5)", () => {
  it("exposes strictly CONCURSO/FESTIVAL types and BORRADOR/PUBLICADO/CANCELADO states", () => {
    expect(EVENTO_TIPOS).toEqual(["CONCURSO", "FESTIVAL"]);
    expect(EVENTO_ESTADOS).toEqual(["BORRADOR", "PUBLICADO", "CANCELADO"]);
  });

  it("allows partial BORRADOR drafts before publishing", () => {
    const partial = validateEventoDraft(
      {
        titulo: "Festival de Marinera en preparación",
        tipo: "FESTIVAL",
        fecha_inicio: null,
        fecha_fin: null,
        ubigeo_codigo: null,
        lugar: null,
        maps_url: null,
      },
      catalog,
    );

    expect(partial.ok).toBe(true);
  });

  it("still validates optional fields in a BORRADOR if provided", () => {
    const invalidDraft = validateEventoDraft(
      {
        titulo: "Borrador con enlaces rotos",
        tipo: "CONCURSO",
        maps_url: "https://example.com/not-google-maps",
        bases_url: "javascript:alert(1)",
        ubigeo_codigo: "999999",
      },
      catalog,
    );

    expect(invalidDraft.ok).toBe(false);
    if (!invalidDraft.ok) {
      const fields = invalidDraft.errors.map((e) => e.field);
      expect(fields).toContain("maps_url");
      expect(fields).toContain("bases_url");
      expect(fields).toContain("ubigeo_codigo");
    }
  });

  it("blocks publishing when any required field (titulo, tipo, fecha_inicio, ubigeo_codigo, lugar, maps_url) is missing or invalid", () => {
    const incomplete = makeValidEvento({
      titulo: "   ",
      fecha_inicio: null,
      ubigeo_codigo: null,
      lugar: "",
      maps_url: "https://waze.com/ul?ll=-15.84,-70.02",
    });

    const result = validateEventoForPublication(incomplete, catalog);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fields = result.errors.map((e) => e.field);
      expect(fields).toEqual(
        expect.arrayContaining([
          "titulo",
          "fecha_inicio",
          "ubigeo_codigo",
          "lugar",
          "maps_url",
        ]),
      );
    }
  });

  it("transitions a complete BORRADOR to PUBLICADO and then to CANCELADO", () => {
    const draft = makeValidEvento({ estado: "BORRADOR" });
    const published = transitionEventoEstado(draft, "PUBLICADO", catalog);
    expect(published.ok).toBe(true);
    if (!published.ok) return;
    expect(published.value.estado).toBe("PUBLICADO");

    const cancelled = transitionEventoEstado(published.value, "CANCELADO", catalog);
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;
    expect(cancelled.value.estado).toBe("CANCELADO");
  });

  it("rejects cancelling an event directly from BORRADOR", () => {
    const draft = makeValidEvento({ estado: "BORRADOR" });
    const result = transitionEventoEstado(draft, "CANCELADO", catalog);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]?.code).toBe("INVALID_STATE_TRANSITION");
    }
  });

  it("blocks transition to PUBLICADO when required fields, optional URLs, or date range are invalid", () => {
    const invalid = makeValidEvento({
      estado: "BORRADOR",
      fecha_inicio: new Date("2026-08-22T14:00:00-05:00"),
      fecha_fin: new Date("2026-08-22T13:00:00-05:00"),
      bases_url: "ftp://invalid-bases.pdf",
      lugar: "",
    });

    const result = transitionEventoEstado(invalid, "PUBLICADO", catalog);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fields = result.errors.map((e) => e.field);
      expect(fields).toEqual(
        expect.arrayContaining(["fecha_fin", "bases_url", "lugar"]),
      );
    }
  });

  it("computes public visibility and upcoming visibility without persisted FINALIZADO", () => {
    expect(isEventoPubliclyVisible("BORRADOR")).toBe(false);
    expect(isEventoPubliclyVisible("PUBLICADO")).toBe(true);
    expect(isEventoPubliclyVisible("CANCELADO")).toBe(true);

    const published = makeValidEvento({ estado: "PUBLICADO" });
    expect(
      isEventoVisibleInUpcoming(published, new Date("2026-08-22T20:00:00-05:00")),
    ).toBe(true);
    expect(
      isEventoVisibleInUpcoming(published, new Date("2026-08-23T00:00:00-05:00")),
    ).toBe(false);

    const draft = makeValidEvento({ estado: "BORRADOR" });
    expect(
      isEventoVisibleInUpcoming(draft, new Date("2026-08-20T10:00:00-05:00")),
    ).toBe(false);
  });
});
