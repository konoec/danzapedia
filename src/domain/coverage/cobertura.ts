import {
  type DomainResult,
  type DomainValidationError,
  fail,
  failSingle,
  ok,
} from "../shared/result";
import { validateHttpUrl } from "../shared/url";

export const PLATAFORMAS_COBERTURA = [
  "YOUTUBE",
  "TIKTOK",
  "FACEBOOK",
  "INSTAGRAM",
] as const;
export type PlataformaCobertura = (typeof PLATAFORMAS_COBERTURA)[number];

export const TIPOS_COBERTURA = ["EN_VIVO", "RESUMEN_VIDEOS"] as const;
export type TipoCobertura = (typeof TIPOS_COBERTURA)[number];

export interface CoberturaEvento {
  id: string;
  evento_id: string;
  productora_id: string;
  plataforma: PlataformaCobertura;
  tipo_cobertura: TipoCobertura;
  url: string;
}

export type CoberturaEventoInput = Omit<CoberturaEvento, "id"> & {
  id?: string;
};

export function getCoberturaUniqueKey(
  cobertura: Pick<
    CoberturaEvento,
    "evento_id" | "productora_id" | "plataforma" | "tipo_cobertura"
  >,
): string {
  return `${cobertura.evento_id}::${cobertura.productora_id}::${cobertura.plataforma}::${cobertura.tipo_cobertura}`;
}

export function validateCobertura<T extends CoberturaEventoInput>(
  input: T,
): DomainResult<T> {
  const errors: DomainValidationError[] = [];

  if (input.evento_id.trim().length === 0) {
    errors.push({
      field: "evento_id",
      code: "REQUIRED_FIELD",
      message: "El evento_id es obligatorio.",
    });
  }

  if (input.productora_id.trim().length === 0) {
    errors.push({
      field: "productora_id",
      code: "REQUIRED_FIELD",
      message: "El productora_id es obligatorio.",
    });
  }

  if (!PLATAFORMAS_COBERTURA.includes(input.plataforma)) {
    errors.push({
      field: "plataforma",
      code: "INVALID_PLATAFORMA",
      message: "La plataforma debe ser YOUTUBE, TIKTOK, FACEBOOK o INSTAGRAM.",
    });
  }

  if (!TIPOS_COBERTURA.includes(input.tipo_cobertura)) {
    errors.push({
      field: "tipo_cobertura",
      code: "INVALID_TIPO_COBERTURA",
      message: "El tipo de cobertura debe ser EN_VIVO o RESUMEN_VIDEOS.",
    });
  }

  const urlResult = validateHttpUrl(input.url, "url");
  if (!urlResult.ok) {
    errors.push(...urlResult.errors);
  }

  if (errors.length > 0) {
    return fail(errors);
  }

  return ok({ ...input, url: urlResult.ok ? urlResult.value : input.url });
}

export function addCoberturaToEvento(
  existing: readonly CoberturaEvento[],
  candidate: CoberturaEvento,
): DomainResult<CoberturaEvento[]> {
  const validated = validateCobertura(candidate);
  if (!validated.ok) {
    return validated;
  }

  const candidateKey = getCoberturaUniqueKey(validated.value);
  const hasDuplicate = existing.some(
    (item) => getCoberturaUniqueKey(item) === candidateKey,
  );

  if (hasDuplicate) {
    return failSingle(
      "cobertura",
      "DUPLICATE_COBERTURA",
      "Ya existe una cobertura registrada para esta combinación de evento, productora, plataforma y tipo.",
    );
  }

  return ok([...existing, validated.value]);
}

export function computeTieneEnVivo(
  coberturas: readonly Pick<CoberturaEvento, "tipo_cobertura">[],
): boolean {
  return coberturas.some((item) => item.tipo_cobertura === "EN_VIVO");
}
