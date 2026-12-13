import type {
  AssignCoberturaResult,
  UnassignCoberturaResult,
} from "@/application/services/admin-cobertura-service";
import {
  EVENTO_ESTADOS,
  type DomainResult,
  type Evento,
  type EventoEstado,
  type EventoTipo,
  PLATAFORMAS_COBERTURA,
  type PlataformaCobertura,
  type Productora,
  type ProductoraInput,
  TIPOS_COBERTURA,
  type TipoCobertura,
} from "@/domain";
import {
  type AdminSessionContext,
  requireAdminSession,
} from "@/infrastructure/auth";
import type { AppContainer } from "@/infrastructure/container";

const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000;
const LOCAL_DATETIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export type AdminActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      errorCode: string;
      message: string;
      fieldErrors: Record<string, string>;
    };

export interface AdminEventoFormInput {
  slug?: string | null;
  titulo: string;
  tipo: EventoTipo;
  fecha_inicio_local?: string | null;
  fecha_fin_local?: string | null;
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

export interface AdminCoberturaFormInput {
  evento_id: string;
  productora_id: string;
  plataforma: string;
  tipo_cobertura: string;
  url: string;
}

export function parseLimaDateTimeInput(
  raw: string | null | undefined,
): Date | null | "INVALID" {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const match = LOCAL_DATETIME_REGEX.exec(trimmed);
  if (!match) {
    return "INVALID";
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] ?? "00"}-05:00`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "INVALID";
  }

  // Verify calendar components did not overflow (e.g., Feb 30 -> Mar 2)
  const limaShifted = new Date(parsed.getTime() - LIMA_OFFSET_MS);
  if (
    limaShifted.getUTCFullYear() !== year ||
    limaShifted.getUTCMonth() + 1 !== month ||
    limaShifted.getUTCDate() !== day ||
    limaShifted.getUTCHours() !== hour ||
    limaShifted.getUTCMinutes() !== minute ||
    limaShifted.getUTCSeconds() !== second
  ) {
    return "INVALID";
  }

  return parsed;
}

export function formatLimaDateTimeInput(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) {
    return "";
  }
  const lima = new Date(date.getTime() - LIMA_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${lima.getUTCFullYear()}-${pad(lima.getUTCMonth() + 1)}-${pad(lima.getUTCDate())}T${pad(lima.getUTCHours())}:${pad(lima.getUTCMinutes())}`;
}

export function sanitizeAdminNextPath(raw: string | null | undefined): string {
  if (typeof raw !== "string") {
    return "/admin/eventos";
  }
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/admin") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/admin/login")
  ) {
    return "/admin/eventos";
  }
  return trimmed;
}

function mapDomainErrors<T>(result: DomainResult<T>): AdminActionResult<T> {
  if (result.ok) {
    return { ok: true, data: result.value };
  }
  const fieldErrors: Record<string, string> = {};
  for (const err of result.errors) {
    if (!fieldErrors[err.field]) {
      fieldErrors[err.field] = err.message;
    }
  }
  const first = result.errors[0];
  return {
    ok: false,
    errorCode: first?.code ?? "VALIDATION_ERROR",
    message:
      result.errors.map((e) => e.message).join(" ") ||
      "Validation failed for the submitted data.",
    fieldErrors,
  };
}

async function authorizeAdmin(
  container: AppContainer,
  headers: Headers,
): Promise<
  | { ok: true; session: AdminSessionContext }
  | { ok: false; response: AdminActionResult<never> }
> {
  const { auth, adminEmail } = container.getAuth();
  const guard = await requireAdminSession(auth, headers, adminEmail);
  if (!guard.ok) {
    return {
      ok: false,
      response: {
        ok: false,
        errorCode: guard.code,
        message: guard.message,
        fieldErrors: {},
      },
    };
  }
  return { ok: true, session: guard.value };
}

export async function getVerifiedAdminSession(
  container: AppContainer,
  headers: Headers,
): Promise<AdminSessionContext | null> {
  const { auth, adminEmail } = container.getAuth();
  const guard = await requireAdminSession(auth, headers, adminEmail);
  return guard.ok ? guard.value : null;
}

export async function executeProtectedAdminRead<T>(
  container: AppContainer,
  headers: Headers,
  loader: () => Promise<T>,
): Promise<AdminActionResult<T>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  const data = await loader();
  return { ok: true, data };
}

function buildEventoRepositoryInput(input: AdminEventoFormInput):
  | {
      ok: true;
      value: {
        slug?: string | null;
        titulo: string;
        tipo: EventoTipo;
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
      };
    }
  | { ok: false; response: AdminActionResult<never> } {
  const fechaInicio = parseLimaDateTimeInput(input.fecha_inicio_local);
  if (fechaInicio === "INVALID") {
    return {
      ok: false,
      response: {
        ok: false,
        errorCode: "INVALID_DATE",
        message: "Invalid start date/time format (America/Lima).",
        fieldErrors: {
          fecha_inicio: "Invalid start date/time format.",
        },
      },
    };
  }

  const fechaFin = parseLimaDateTimeInput(input.fecha_fin_local);
  if (fechaFin === "INVALID") {
    return {
      ok: false,
      response: {
        ok: false,
        errorCode: "INVALID_DATE",
        message: "Invalid end date/time format (America/Lima).",
        fieldErrors: {
          fecha_fin: "Invalid end date/time format.",
        },
      },
    };
  }

  return {
    ok: true,
    value: {
      slug: input.slug ?? null,
      titulo: input.titulo,
      tipo: input.tipo,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      ubigeo_codigo: input.ubigeo_codigo?.trim() || null,
      lugar: input.lugar?.trim() || null,
      maps_url: input.maps_url?.trim() || null,
      organizador: input.organizador?.trim() || null,
      modalidad_ingreso: input.modalidad_ingreso?.trim() || null,
      bases_url: input.bases_url?.trim() || null,
      contacto_url: input.contacto_url?.trim() || null,
      afiche_url: input.afiche_url?.trim() || null,
      descripcion: input.descripcion?.trim() || null,
    },
  };
}

export async function executeCreateEventoDraft(
  container: AppContainer,
  headers: Headers,
  input: AdminEventoFormInput,
): Promise<AdminActionResult<Evento>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  const parsed = buildEventoRepositoryInput(input);
  if (!parsed.ok) return parsed.response;

  const result = await container.adminEventoService.createDraft(parsed.value);
  return mapDomainErrors(result);
}

export async function executeUpdateEvento(
  container: AppContainer,
  headers: Headers,
  id: string,
  input: AdminEventoFormInput,
): Promise<AdminActionResult<Evento>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  const parsed = buildEventoRepositoryInput(input);
  if (!parsed.ok) return parsed.response;

  const result = await container.adminEventoService.update(id, parsed.value);
  return mapDomainErrors(result);
}

export async function executeTransitionEventoEstado(
  container: AppContainer,
  headers: Headers,
  id: string,
  targetEstado: string,
): Promise<AdminActionResult<Evento>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  if (!(EVENTO_ESTADOS as readonly string[]).includes(targetEstado)) {
    return {
      ok: false,
      errorCode: "INVALID_ESTADO",
      message: "Invalid target event status.",
      fieldErrors: { estado: "Invalid target event status." },
    };
  }

  const result = await container.adminEventoService.transitionEstado(
    id,
    targetEstado as EventoEstado,
  );
  return mapDomainErrors(result);
}

export async function executeDeleteEvento(
  container: AppContainer,
  headers: Headers,
  id: string,
): Promise<AdminActionResult<{ id: string }>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  const result = await container.adminEventoService.remove(id);
  return mapDomainErrors(result);
}

export async function executeCreateProductora(
  container: AppContainer,
  headers: Headers,
  input: ProductoraInput,
): Promise<AdminActionResult<Productora>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  const result = await container.adminProductoraService.create(input);
  return mapDomainErrors(result);
}

export async function executeUpdateProductora(
  container: AppContainer,
  headers: Headers,
  id: string,
  input: ProductoraInput,
): Promise<AdminActionResult<Productora>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  const result = await container.adminProductoraService.update(id, input);
  return mapDomainErrors(result);
}

export async function executeDeleteProductora(
  container: AppContainer,
  headers: Headers,
  id: string,
): Promise<AdminActionResult<{ id: string }>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  const result = await container.adminProductoraService.remove(id);
  return mapDomainErrors(result);
}

export async function executeAssignCobertura(
  container: AppContainer,
  headers: Headers,
  input: AdminCoberturaFormInput,
): Promise<AdminActionResult<AssignCoberturaResult>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  if (!(PLATAFORMAS_COBERTURA as readonly string[]).includes(input.plataforma)) {
    return {
      ok: false,
      errorCode: "INVALID_PLATAFORMA",
      message: "Select a valid coverage platform.",
      fieldErrors: { plataforma: "Select a valid coverage platform." },
    };
  }

  if (!(TIPOS_COBERTURA as readonly string[]).includes(input.tipo_cobertura)) {
    return {
      ok: false,
      errorCode: "INVALID_TIPO_COBERTURA",
      message: "Select a valid coverage type.",
      fieldErrors: { tipo_cobertura: "Select a valid coverage type." },
    };
  }

  const result = await container.adminCoberturaService.assign({
    evento_id: input.evento_id,
    productora_id: input.productora_id,
    plataforma: input.plataforma as PlataformaCobertura,
    tipo_cobertura: input.tipo_cobertura as TipoCobertura,
    url: input.url,
  });
  return mapDomainErrors(result);
}

export async function executeUnassignCobertura(
  container: AppContainer,
  headers: Headers,
  eventoId: string,
  coberturaId: string,
): Promise<AdminActionResult<UnassignCoberturaResult>> {
  const authCheck = await authorizeAdmin(container, headers);
  if (!authCheck.ok) return authCheck.response;

  const result = await container.adminCoberturaService.unassign(
    eventoId,
    coberturaId,
  );
  return mapDomainErrors(result);
}
