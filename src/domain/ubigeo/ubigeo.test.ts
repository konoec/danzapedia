import { describe, expect, it } from "vitest";
import {
  createUbigeoCatalog,
  isValidUbigeoCodigo,
  parseUbigeoCodigo,
  validateUbigeoDistritoCodigo,
  validateUbigeoHierarchy,
} from "./ubigeo";

const sampleCatalog = createUbigeoCatalog({
  departamentos: [
    { codigo: "15", nombre: "Lima" },
    { codigo: "21", nombre: "Puno" },
  ],
  provincias: [
    { codigo: "1501", departamento_codigo: "15", nombre: "Lima" },
    { codigo: "1505", departamento_codigo: "15", nombre: "Cañete" },
    { codigo: "2101", departamento_codigo: "21", nombre: "Puno" },
  ],
  distritos: [
    {
      codigo: "150101",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "Lima",
    },
    {
      codigo: "150131",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "San Borja",
    },
    {
      codigo: "210101",
      provincia_codigo: "2101",
      departamento_codigo: "21",
      nombre: "Puno",
    },
  ],
});

describe("UBIGEO hierarchy validation (S3)", () => {
  it("validates 6-digit INEI code format", () => {
    expect(isValidUbigeoCodigo("150131")).toBe(true);
    expect(isValidUbigeoCodigo("210101")).toBe(true);
    expect(isValidUbigeoCodigo("000000")).toBe(false);
    expect(isValidUbigeoCodigo("15013")).toBe(false);
    expect(isValidUbigeoCodigo("1501311")).toBe(false);
    expect(isValidUbigeoCodigo("1501AB")).toBe(false);
    expect(isValidUbigeoCodigo("")).toBe(false);
  });

  it("parses departamento, provincia, and distrito prefixes from a valid 6-digit code", () => {
    expect(parseUbigeoCodigo("150131")).toEqual({
      departamento_codigo: "15",
      provincia_codigo: "1501",
      distrito_codigo: "150131",
    });
    expect(parseUbigeoCodigo("invalid")).toBeNull();
  });

  it("accepts a valid district belonging to its province and department", () => {
    const result = validateUbigeoHierarchy(
      {
        departamento_codigo: "15",
        provincia_codigo: "1501",
        distrito_codigo: "150131",
      },
      sampleCatalog,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.nombre).toBe("San Borja");
    }
  });

  it("rejects a district that does not belong to the specified province", () => {
    const result = validateUbigeoHierarchy(
      {
        departamento_codigo: "15",
        provincia_codigo: "1505",
        distrito_codigo: "150131",
      },
      sampleCatalog,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.code === "UBIGEO_HIERARCHY_MISMATCH")).toBe(true);
    }
  });

  it("rejects a province that does not belong to the specified department", () => {
    const result = validateUbigeoHierarchy(
      {
        departamento_codigo: "21",
        provincia_codigo: "1501",
        distrito_codigo: "150131",
      },
      sampleCatalog,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.code === "UBIGEO_HIERARCHY_MISMATCH")).toBe(true);
    }
  });

  it("rejects an unknown 6-digit district code not present in the closed catalog", () => {
    const result = validateUbigeoDistritoCodigo("150199", sampleCatalog);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]?.code).toBe("UBIGEO_NOT_FOUND");
    }
  });

  it("accepts a known 6-digit district code with intact parent hierarchy", () => {
    const result = validateUbigeoDistritoCodigo("210101", sampleCatalog);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.departamento_codigo).toBe("21");
      expect(result.value.provincia_codigo).toBe("2101");
    }
  });
});
