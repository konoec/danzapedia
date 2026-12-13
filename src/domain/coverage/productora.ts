import {
  type DomainResult,
  type DomainValidationError,
  fail,
  ok,
} from "../shared/result";
import { generateSlug } from "../shared/slug";
import { validateHttpUrl } from "../shared/url";

export interface Productora {
  id: string;
  slug: string;
  nombre: string;
  logo_url: string | null;
  youtube_url: string | null;
  tiktok_url: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
}

export interface ProductoraInput {
  nombre: string;
  slug?: string | null;
  logo_url?: string | null;
  youtube_url?: string | null;
  tiktok_url?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
}

export interface ValidatedProductoraInput {
  nombre: string;
  slug: string;
  logo_url: string | null;
  youtube_url: string | null;
  tiktok_url: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
}

function validateOptionalUrlField(
  value: string | null | undefined,
  field: string,
  errors: DomainValidationError[],
): string | null {
  if (!value || value.trim().length === 0) {
    return null;
  }
  const result = validateHttpUrl(value, field);
  if (!result.ok) {
    errors.push(...result.errors);
    return null;
  }
  return result.value;
}

export function validateProductora(
  input: ProductoraInput,
): DomainResult<ValidatedProductoraInput> {
  const errors: DomainValidationError[] = [];
  const nombre = input.nombre.trim();

  if (nombre.length === 0) {
    errors.push({
      field: "nombre",
      code: "REQUIRED_FIELD",
      message: "El nombre de la productora es obligatorio.",
    });
  }

  const rawSlug =
    input.slug && input.slug.trim().length > 0 ? input.slug : nombre;
  const slug = generateSlug(rawSlug);
  if (nombre.length > 0 && slug.length === 0) {
    errors.push({
      field: "slug",
      code: "INVALID_SLUG",
      message: "No se pudo generar un slug válido para la productora.",
    });
  }

  const logo_url = validateOptionalUrlField(input.logo_url, "logo_url", errors);
  const youtube_url = validateOptionalUrlField(
    input.youtube_url,
    "youtube_url",
    errors,
  );
  const tiktok_url = validateOptionalUrlField(
    input.tiktok_url,
    "tiktok_url",
    errors,
  );
  const facebook_url = validateOptionalUrlField(
    input.facebook_url,
    "facebook_url",
    errors,
  );
  const instagram_url = validateOptionalUrlField(
    input.instagram_url,
    "instagram_url",
    errors,
  );

  if (errors.length > 0) {
    return fail(errors);
  }

  return ok({
    nombre,
    slug,
    logo_url,
    youtube_url,
    tiktok_url,
    facebook_url,
    instagram_url,
  });
}
