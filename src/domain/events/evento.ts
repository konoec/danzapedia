import {
  type DomainResult,
  type DomainValidationError,
  fail,
  failSingle,
  ok,
} from "../shared/result";
import { validateGoogleMapsUrl, validateHttpUrl } from "../shared/url";
import {
  isValidUbigeoCodigo,
  type UbigeoCatalog,
  validateUbigeoDistritoCodigo,
} from "../ubigeo/ubigeo";
import { isEventPast, validateEventDates } from "./dates";

export const EVENTO_TIPOS = ["CONCURSO", "FESTIVAL"] as const;
export type EventoTipo = (typeof EVENTO_TIPOS)[number];

export const EVENTO_ESTADOS = ["BORRADOR", "PUBLICADO", "CANCELADO"] as const;
export type EventoEstado = (typeof EVENTO_ESTADOS)[number];

export interface Evento {
  id: string;
  slug: string;
  titulo: string;
  tipo: EventoTipo;
  estado: EventoEstado;
  fecha_inicio: Date | null;
  fecha_fin: Date | null;
  ubigeo_codigo: string | null;
  lugar: string | null;
  maps_url: string | null;
  organizador: string | null;
  modalidad_ingreso: string | null;
  bases_url: string | null;
  contacto_url: string | null;
  afiche_url: string | null;
  descripcion: string | null;
}

export interface EventoDraftInput {
  titulo: string;
  tipo: EventoTipo;
  fecha_inicio?: Date | null;
  fecha_fin?: Date | null;
  ubigeo_codigo?: string | null;
  lugar?: string | null;
  maps_url?: string | null;
  organizador?: string | null;
  modalidad_ingreso?: string | null;
  bases_url?: string | null;
  contacto_url?: string | null;
  afiche_url?: string | null;
  descripcion?: string | null;
}

function isNonEmptyString(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validateOptionalUrl(
  value: string | null | undefined,
  field: string,
  errors: DomainValidationError[],
): void {
  if (!isNonEmptyString(value)) {
    return;
  }
  const result = validateHttpUrl(value, field);
  if (!result.ok) {
    errors.push(...result.errors);
  }
}

export function validateEventoDraft(
  input: EventoDraftInput,
  catalog?: UbigeoCatalog,
): DomainResult<EventoDraftInput> {
  const errors: DomainValidationError[] = [];

  if (!isNonEmptyString(input.titulo)) {
    errors.push({
      field: "titulo",
      code: "REQUIRED_FIELD",
      message: "El título del evento es obligatorio.",
    });
  }

  if (!EVENTO_TIPOS.includes(input.tipo)) {
    errors.push({
      field: "tipo",
      code: "INVALID_EVENTO_TIPO",
      message: "El tipo de evento debe ser CONCURSO o FESTIVAL.",
    });
  }

  const dateResult = validateEventDates(input.fecha_inicio, input.fecha_fin);
  if (!dateResult.ok) {
    errors.push(...dateResult.errors);
  }

  if (isNonEmptyString(input.ubigeo_codigo)) {
    if (catalog) {
      const ubigeoResult = validateUbigeoDistritoCodigo(
        input.ubigeo_codigo,
        catalog,
      );
      if (!ubigeoResult.ok) {
        errors.push(...ubigeoResult.errors);
      }
    } else if (!isValidUbigeoCodigo(input.ubigeo_codigo)) {
      errors.push({
        field: "ubigeo_codigo",
        code: "INVALID_UBIGEO_FORMAT",
        message: "El código UBIGEO debe tener exactamente 6 dígitos numéricos.",
      });
    }
  }

  if (isNonEmptyString(input.maps_url)) {
    const mapsResult = validateGoogleMapsUrl(input.maps_url, "maps_url");
    if (!mapsResult.ok) {
      errors.push(...mapsResult.errors);
    }
  }

  validateOptionalUrl(input.bases_url, "bases_url", errors);
  validateOptionalUrl(input.contacto_url, "contacto_url", errors);
  validateOptionalUrl(input.afiche_url, "afiche_url", errors);

  return errors.length > 0 ? fail(errors) : ok(input);
}

export function validateEventoForPublication(
  input: EventoDraftInput,
  catalog: UbigeoCatalog,
): DomainResult<EventoDraftInput> {
  const errors: DomainValidationError[] = [];

  if (!isNonEmptyString(input.titulo)) {
    errors.push({
      field: "titulo",
      code: "REQUIRED_FIELD",
      message: "El título es obligatorio para publicar el evento.",
    });
  }

  if (!EVENTO_TIPOS.includes(input.tipo)) {
    errors.push({
      field: "tipo",
      code: "INVALID_EVENTO_TIPO",
      message: "El tipo de evento debe ser CONCURSO o FESTIVAL.",
    });
  }

  if (!input.fecha_inicio) {
    errors.push({
      field: "fecha_inicio",
      code: "REQUIRED_FIELD",
      message: "La fecha de inicio es obligatoria para publicar el evento.",
    });
  } else {
    const dateResult = validateEventDates(input.fecha_inicio, input.fecha_fin);
    if (!dateResult.ok) {
      errors.push(...dateResult.errors);
    }
  }

  if (!isNonEmptyString(input.ubigeo_codigo)) {
    errors.push({
      field: "ubigeo_codigo",
      code: "REQUIRED_FIELD",
      message: "El distrito (UBIGEO) es obligatorio para publicar el evento.",
    });
  } else {
    const ubigeoResult = validateUbigeoDistritoCodigo(
      input.ubigeo_codigo,
      catalog,
    );
    if (!ubigeoResult.ok) {
      errors.push(...ubigeoResult.errors);
    }
  }

  if (!isNonEmptyString(input.lugar)) {
    errors.push({
      field: "lugar",
      code: "REQUIRED_FIELD",
      message: "El lugar (coliseo, plaza o dirección) es obligatorio para publicar.",
    });
  }

  if (!isNonEmptyString(input.maps_url)) {
    errors.push({
      field: "maps_url",
      code: "REQUIRED_FIELD",
      message: "El enlace de Google Maps es obligatorio para publicar.",
    });
  } else {
    const mapsResult = validateGoogleMapsUrl(input.maps_url, "maps_url");
    if (!mapsResult.ok) {
      errors.push(...mapsResult.errors);
    }
  }

  validateOptionalUrl(input.bases_url, "bases_url", errors);
  validateOptionalUrl(input.contacto_url, "contacto_url", errors);
  validateOptionalUrl(input.afiche_url, "afiche_url", errors);

  return errors.length > 0 ? fail(errors) : ok(input);
}

export function transitionEventoEstado(
  evento: Evento,
  targetEstado: EventoEstado,
  catalog: UbigeoCatalog,
): DomainResult<Evento> {
  if (!EVENTO_ESTADOS.includes(targetEstado)) {
    return failSingle(
      "estado",
      "INVALID_EVENTO_ESTADO",
      "El estado del evento debe ser BORRADOR, PUBLICADO o CANCELADO.",
    );
  }

  if (targetEstado === "BORRADOR") {
    return ok({ ...evento, estado: "BORRADOR" });
  }

  if (targetEstado === "PUBLICADO") {
    const publicationCheck = validateEventoForPublication(evento, catalog);
    if (!publicationCheck.ok) {
      return publicationCheck;
    }
    return ok({ ...evento, estado: "PUBLICADO" });
  }

  // targetEstado === "CANCELADO"
  if (evento.estado === "BORRADOR") {
    return failSingle(
      "estado",
      "INVALID_STATE_TRANSITION",
      "No se puede cancelar un evento en estado BORRADOR; solo se cancelan eventos publicados.",
    );
  }

  return ok({ ...evento, estado: "CANCELADO" });
}

export function isEventoPubliclyVisible(estado: EventoEstado): boolean {
  return estado === "PUBLICADO" || estado === "CANCELADO";
}

export function isEventoVisibleInUpcoming(
  evento: Pick<Evento, "estado" | "fecha_inicio" | "fecha_fin">,
  now: Date,
): boolean {
  if (!isEventoPubliclyVisible(evento.estado) || !evento.fecha_inicio) {
    return false;
  }

  return !isEventPast(
    { fecha_inicio: evento.fecha_inicio, fecha_fin: evento.fecha_fin },
    now,
  );
}
