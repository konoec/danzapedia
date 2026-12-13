import { describe, expect, it } from "vitest";
import {
  addCoberturaToEvento,
  computeTieneEnVivo,
  PLATAFORMAS_COBERTURA,
  TIPOS_COBERTURA,
  validateCobertura,
  type CoberturaEvento,
} from "./cobertura";
import { validateProductora } from "./productora";

describe("Productora and CoberturaEvento rules (S6)", () => {
  describe("Productora validation", () => {
    it("accepts a valid productora and derives slug from nombre when omitted", () => {
      const result = validateProductora({
        nombre: "Producciones Perú Folclor",
        logo_url: "https://cdn.example.org/logos/peru-folclor.png",
        youtube_url: "https://www.youtube.com/@perufolclor",
        tiktok_url: "https://www.tiktok.com/@perufolclor",
        facebook_url: "https://www.facebook.com/perufolclor",
        instagram_url: "https://www.instagram.com/perufolclor",
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.slug).toBe("producciones-peru-folclor");
      }
    });

    it("rejects blank nombre or invalid social/logo URLs", () => {
      const result = validateProductora({
        nombre: "   ",
        logo_url: "ftp://bad-logo.png",
        youtube_url: "youtube.com/@sin-esquema",
        tiktok_url: "javascript:void(0)",
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        const fields = result.errors.map((e) => e.field);
        expect(fields).toEqual(
          expect.arrayContaining(["nombre", "logo_url", "youtube_url", "tiktok_url"]),
        );
      }
    });
  });

  describe("CoberturaEvento rules", () => {
    const baseCoverage: CoberturaEvento = {
      id: "cov-1",
      evento_id: "evt-1",
      productora_id: "prod-1",
      plataforma: "YOUTUBE",
      tipo_cobertura: "EN_VIVO",
      url: "https://www.youtube.com/watch?v=abc123",
    };

    it("exposes strictly the allowed platforms and coverage types", () => {
      expect(PLATAFORMAS_COBERTURA).toEqual([
        "YOUTUBE",
        "TIKTOK",
        "FACEBOOK",
        "INSTAGRAM",
      ]);
      expect(TIPOS_COBERTURA).toEqual(["EN_VIVO", "RESUMEN_VIDEOS"]);
    });

    it("validates coverage URL and required identifiers", () => {
      expect(validateCobertura(baseCoverage).ok).toBe(true);

      const invalid = validateCobertura({
        ...baseCoverage,
        url: "not-a-url",
      });
      expect(invalid.ok).toBe(false);
      if (!invalid.ok) {
        expect(invalid.errors[0]?.field).toBe("url");
      }
    });

    it("prevents duplicate (evento_id, productora_id, plataforma, tipo_cobertura) combinations", () => {
      const duplicate: CoberturaEvento = {
        ...baseCoverage,
        id: "cov-2",
        url: "https://www.youtube.com/watch?v=other",
      };

      const res = addCoberturaToEvento([baseCoverage], duplicate);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.errors[0]?.code).toBe("DUPLICATE_COBERTURA");
      }
    });

    it("allows the same productora on the same platform with a different tipo_cobertura", () => {
      const videos: CoberturaEvento = {
        ...baseCoverage,
        id: "cov-2",
        tipo_cobertura: "RESUMEN_VIDEOS",
        url: "https://www.youtube.com/playlist?list=xyz",
      };

      const res = addCoberturaToEvento([baseCoverage], videos);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.value).toHaveLength(2);
      }
    });

    it("computes tiene_en_vivo automatically from event coverages", () => {
      expect(computeTieneEnVivo([])).toBe(false);
      expect(
        computeTieneEnVivo([{ tipo_cobertura: "RESUMEN_VIDEOS" }]),
      ).toBe(false);
      expect(
        computeTieneEnVivo([
          { tipo_cobertura: "RESUMEN_VIDEOS" },
          { tipo_cobertura: "EN_VIVO" },
        ]),
      ).toBe(true);
    });
  });
});
