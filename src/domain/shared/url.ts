import { type DomainResult, failSingle, ok } from "./result";

const GOOGLE_MAPS_SUBDOMAIN_RE = /^maps\.google\.[a-z]{2,3}(\.[a-z]{2})?$/;
const GOOGLE_MAIN_DOMAIN_RE = /^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/;

function parseHttpUrl(value: string): URL | null {
  const trimmed = value.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  if (parsed.hostname.length === 0) {
    return null;
  }

  return parsed;
}

export function isValidHttpUrl(value: string): boolean {
  return parseHttpUrl(value) !== null;
}

export function validateHttpUrl(
  value: string,
  field = "url",
): DomainResult<string> {
  const parsed = parseHttpUrl(value);
  if (!parsed) {
    return failSingle(
      field,
      "INVALID_HTTP_URL",
      `El campo ${field} debe ser una URL válida con formato http:// o https://.`,
    );
  }

  return ok(value.trim());
}

export function isValidGoogleMapsUrl(value: string): boolean {
  const parsed = parseHttpUrl(value);
  if (!parsed) {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  if (host === "maps.app.goo.gl") {
    return pathname.length > 1;
  }

  if (host === "goo.gl") {
    return pathname.startsWith("/maps/") && pathname.length > "/maps/".length;
  }

  if (GOOGLE_MAPS_SUBDOMAIN_RE.test(host)) {
    return true;
  }

  if (GOOGLE_MAIN_DOMAIN_RE.test(host)) {
    return pathname === "/maps" || pathname.startsWith("/maps/");
  }

  return false;
}

export function validateGoogleMapsUrl(
  value: string,
  field = "maps_url",
): DomainResult<string> {
  if (!isValidGoogleMapsUrl(value)) {
    return failSingle(
      field,
      "INVALID_GOOGLE_MAPS_URL",
      `El campo ${field} debe ser un enlace válido de Google Maps.`,
    );
  }

  return ok(value.trim());
}
