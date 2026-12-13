import { type DomainResult, failSingle, ok } from "../shared/result";

const UBIGEO_6_DIGITS_RE = /^\d{6}$/;
const UBIGEO_4_DIGITS_RE = /^\d{4}$/;
const UBIGEO_2_DIGITS_RE = /^\d{2}$/;

export interface UbigeoDepartamento {
  codigo: string;
  nombre: string;
}

export interface UbigeoProvincia {
  codigo: string;
  departamento_codigo: string;
  nombre: string;
}

export interface UbigeoDistrito {
  codigo: string;
  provincia_codigo: string;
  departamento_codigo: string;
  nombre: string;
}

export interface UbigeoCatalog {
  getDepartamento(codigo: string): UbigeoDepartamento | undefined;
  getProvincia(codigo: string): UbigeoProvincia | undefined;
  getDistrito(codigo: string): UbigeoDistrito | undefined;
}

export interface UbigeoHierarchyInput {
  departamento_codigo: string;
  provincia_codigo: string;
  distrito_codigo: string;
}

export interface ParsedUbigeoCodigo {
  departamento_codigo: string;
  provincia_codigo: string;
  distrito_codigo: string;
}

export function createUbigeoCatalog(data: {
  departamentos: readonly UbigeoDepartamento[];
  provincias: readonly UbigeoProvincia[];
  distritos: readonly UbigeoDistrito[];
}): UbigeoCatalog {
  const departamentos = new Map(data.departamentos.map((d) => [d.codigo, d]));
  const provincias = new Map(data.provincias.map((p) => [p.codigo, p]));
  const distritos = new Map(data.distritos.map((d) => [d.codigo, d]));

  return {
    getDepartamento: (codigo) => departamentos.get(codigo),
    getProvincia: (codigo) => provincias.get(codigo),
    getDistrito: (codigo) => distritos.get(codigo),
  };
}

export function isValidUbigeoCodigo(codigo: string): boolean {
  const trimmed = codigo.trim();
  return UBIGEO_6_DIGITS_RE.test(trimmed) && trimmed !== "000000";
}

export function parseUbigeoCodigo(codigo: string): ParsedUbigeoCodigo | null {
  const trimmed = codigo.trim();
  if (!isValidUbigeoCodigo(trimmed)) {
    return null;
  }

  return {
    departamento_codigo: trimmed.slice(0, 2),
    provincia_codigo: trimmed.slice(0, 4),
    distrito_codigo: trimmed,
  };
}

export function validateUbigeoHierarchy(
  input: UbigeoHierarchyInput,
  catalog: UbigeoCatalog,
): DomainResult<UbigeoDistrito> {
  const depCode = input.departamento_codigo.trim();
  const provCode = input.provincia_codigo.trim();
  const distCode = input.distrito_codigo.trim();

  if (
    !UBIGEO_2_DIGITS_RE.test(depCode) ||
    !UBIGEO_4_DIGITS_RE.test(provCode) ||
    !isValidUbigeoCodigo(distCode)
  ) {
    return failSingle(
      "ubigeo_codigo",
      "INVALID_UBIGEO_FORMAT",
      "Los códigos UBIGEO deben seguir el formato INEI (2, 4 y 6 dígitos).",
    );
  }

  if (!provCode.startsWith(depCode) || !distCode.startsWith(provCode)) {
    return failSingle(
      "ubigeo_codigo",
      "UBIGEO_HIERARCHY_MISMATCH",
      "El distrito debe pertenecer a la provincia y la provincia al departamento seleccionados.",
    );
  }

  const departamento = catalog.getDepartamento(depCode);
  const provincia = catalog.getProvincia(provCode);
  const distrito = catalog.getDistrito(distCode);

  if (!departamento || !provincia || !distrito) {
    return failSingle(
      "ubigeo_codigo",
      "UBIGEO_NOT_FOUND",
      "El código UBIGEO no existe en el catálogo oficial del INEI.",
    );
  }

  if (
    provincia.departamento_codigo !== departamento.codigo ||
    distrito.provincia_codigo !== provincia.codigo ||
    distrito.departamento_codigo !== departamento.codigo
  ) {
    return failSingle(
      "ubigeo_codigo",
      "UBIGEO_HIERARCHY_MISMATCH",
      "Inconsistencia jerárquica entre distrito, provincia y departamento en el catálogo UBIGEO.",
    );
  }

  return ok(distrito);
}

export function validateUbigeoDistritoCodigo(
  ubigeo_codigo: string,
  catalog: UbigeoCatalog,
): DomainResult<UbigeoDistrito> {
  const parsed = parseUbigeoCodigo(ubigeo_codigo);
  if (!parsed) {
    return failSingle(
      "ubigeo_codigo",
      "INVALID_UBIGEO_FORMAT",
      "El código UBIGEO debe tener exactamente 6 dígitos numéricos del INEI.",
    );
  }

  return validateUbigeoHierarchy(parsed, catalog);
}
