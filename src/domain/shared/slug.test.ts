import { describe, expect, it } from "vitest";
import { generateSlug } from "./slug";

describe("Slug generator (S2)", () => {
  it("normalizes accents, ñ, uppercase, and punctuation into clean URL slugs", () => {
    expect(
      generateSlug("XXIV Concurso Nacional de Marinera Norteña — Perú 2026!"),
    ).toBe("xxiv-concurso-nacional-de-marinera-nortena-peru-2026");
  });

  it("handles Peruvian place names with diacritics and multiple spaces", () => {
    expect(generateSlug("  Festival   Áncash & Apurímac: Huánuco / Ñusta  ")).toBe(
      "festival-ancash-apurimac-huanuco-nusta",
    );
  });

  it("returns empty string when input contains no alphanumeric characters", () => {
    expect(generateSlug("   --- !!!   ")).toBe("");
  });
});
