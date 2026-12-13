import { describe, expect, it } from "vitest";
import {
  isValidGoogleMapsUrl,
  isValidHttpUrl,
  validateGoogleMapsUrl,
  validateHttpUrl,
} from "./url";

describe("URL validation (S2)", () => {
  describe("isValidHttpUrl", () => {
    it("accepts valid http and https URLs", () => {
      expect(isValidHttpUrl("https://danzapedia.pe/bases.pdf")).toBe(true);
      expect(isValidHttpUrl("http://example.org/evento?id=12")).toBe(true);
      expect(isValidHttpUrl("https://www.youtube.com/@folcloreperu")).toBe(true);
      expect(isValidHttpUrl("https://wa.me/51999999999")).toBe(true);
    });

    it("rejects non-http protocols, malformed strings, and blanks", () => {
      expect(isValidHttpUrl("")).toBe(false);
      expect(isValidHttpUrl("   ")).toBe(false);
      expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);
      expect(isValidHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
      expect(isValidHttpUrl("ftp://files.example.com/bases.pdf")).toBe(false);
      expect(isValidHttpUrl("mailto:contacto@danzapedia.pe")).toBe(false);
      expect(isValidHttpUrl("www.youtube.com/@folcloreperu")).toBe(false);
      expect(isValidHttpUrl("/eventos/concurso-puno")).toBe(false);
      expect(isValidHttpUrl("https://")).toBe(false);
      expect(isValidHttpUrl("https://example.com/con espacio")).toBe(false);
    });

    it("returns normalized trimmed URL via validateHttpUrl", () => {
      const ok = validateHttpUrl("  https://example.com/bases  ", "bases_url");
      expect(ok).toEqual({ ok: true, value: "https://example.com/bases" });

      const err = validateHttpUrl("ftp://bad.url", "bases_url");
      expect(err.ok).toBe(false);
      if (!err.ok) {
        expect(err.errors[0]?.field).toBe("bases_url");
        expect(err.errors[0]?.code).toBe("INVALID_HTTP_URL");
      }
    });
  });

  describe("isValidGoogleMapsUrl", () => {
    it("accepts official Google Maps URL formats", () => {
      expect(isValidGoogleMapsUrl("https://maps.app.goo.gl/AbCdEf123456")).toBe(true);
      expect(isValidGoogleMapsUrl("https://goo.gl/maps/XyZ987654")).toBe(true);
      expect(
        isValidGoogleMapsUrl("https://www.google.com/maps/place/Coliseo+Eduardo+Dibos/@-12.104,-77.002,17z"),
      ).toBe(true);
      expect(
        isValidGoogleMapsUrl("https://google.com.pe/maps?q=-15.8402,-70.0219"),
      ).toBe(true);
      expect(
        isValidGoogleMapsUrl("https://maps.google.com/?q=Estadio+Enrique+Torres+Belon"),
      ).toBe(true);
      expect(
        isValidGoogleMapsUrl("https://maps.google.com.pe/maps?q=Huancayo"),
      ).toBe(true);
    });

    it("rejects non-Google-Maps URLs, spoofed hosts, and incomplete short links", () => {
      expect(isValidGoogleMapsUrl("https://www.google.com/search?q=coliseo")).toBe(false);
      expect(isValidGoogleMapsUrl("https://www.google.com/")).toBe(false);
      expect(isValidGoogleMapsUrl("https://maps.app.goo.gl/")).toBe(false);
      expect(isValidGoogleMapsUrl("https://goo.gl/other/123")).toBe(false);
      expect(isValidGoogleMapsUrl("https://evil-google.com/maps/place/foo")).toBe(false);
      expect(isValidGoogleMapsUrl("https://maps.google.com.evil.com/?q=lima")).toBe(false);
      expect(isValidGoogleMapsUrl("https://waze.com/ul?ll=-12.04,-77.03")).toBe(false);
      expect(isValidGoogleMapsUrl("https://www.openstreetmap.org/#map=16/-12.04/-77.03")).toBe(false);
      expect(isValidGoogleMapsUrl("javascript:alert('maps.google.com')")).toBe(false);
    });

    it("returns structured error via validateGoogleMapsUrl", () => {
      const result = validateGoogleMapsUrl("https://example.com/lugar", "maps_url");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors[0]?.field).toBe("maps_url");
        expect(result.errors[0]?.code).toBe("INVALID_GOOGLE_MAPS_URL");
      }
    });
  });
});
