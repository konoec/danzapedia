"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  EVENTO_ESTADOS,
  EVENTO_TIPOS,
  type EventoEstado,
  type EventoTipo,
  PLATAFORMAS_COBERTURA,
  type PlataformaCobertura,
  TIPOS_COBERTURA,
  type TipoCobertura,
} from "@/domain";
import { normalizeEmail } from "@/infrastructure/auth";
import { getAppContainer } from "@/infrastructure/container";
import {
  type AdminActionResult,
  executeAssignCobertura,
  executeCreateEventoDraft,
  executeCreateProductora,
  executeDeleteEvento,
  executeDeleteProductora,
  executeTransitionEventoEstado,
  executeUnassignCobertura,
  executeUpdateEvento,
  executeUpdateProductora,
  sanitizeAdminNextPath,
} from "@/infrastructure/http/admin-action-executor";

export interface LoginActionState {
  error: string | null;
}

function getFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function parseEventoTipo(raw: string): EventoTipo {
  return (EVENTO_TIPOS as readonly string[]).includes(raw)
    ? (raw as EventoTipo)
    : "CONCURSO";
}

function parseEventoEstado(raw: string): EventoEstado | null {
  return (EVENTO_ESTADOS as readonly string[]).includes(raw)
    ? (raw as EventoEstado)
    : null;
}

function parsePlataforma(raw: string): PlataformaCobertura | null {
  return (PLATAFORMAS_COBERTURA as readonly string[]).includes(raw)
    ? (raw as PlataformaCobertura)
    : null;
}

function parseTipoCobertura(raw: string): TipoCobertura | null {
  return (TIPOS_COBERTURA as readonly string[]).includes(raw)
    ? (raw as TipoCobertura)
    : null;
}

export async function adminLoginAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const email = normalizeEmail(getFormString(formData, "email"));
  const password = getFormString(formData, "password");
  const nextPath = sanitizeAdminNextPath(getFormString(formData, "next"));

  if (!email || !password) {
    return { error: "Ingresa tu correo electrónico y contraseña." };
  }

  const { auth, adminEmail } = getAppContainer().getAuth();
  if (email !== adminEmail) {
    return { error: "Credenciales inválidas." };
  }

  try {
    await auth.api.signInEmail({
      body: {
        email,
        password,
      },
      headers: await headers(),
    });
  } catch {
    return { error: "Credenciales inválidas." };
  }

  redirect(nextPath);
}

export async function adminLogoutAction(): Promise<void> {
  const { auth } = getAppContainer().getAuth();
  await auth.api.signOut({
    headers: await headers(),
  });
  redirect("/admin/login");
}

export async function createEventoDraftAction(
  formData: FormData,
): Promise<AdminActionResult<{ id: string }>> {
  const result = await executeCreateEventoDraft(
    getAppContainer(),
    await headers(),
    {
      slug: getFormString(formData, "slug") || null,
      titulo: getFormString(formData, "titulo"),
      tipo: parseEventoTipo(getFormString(formData, "tipo")),
      fecha_inicio_local: getFormString(formData, "fecha_inicio") || null,
      fecha_fin_local: getFormString(formData, "fecha_fin") || null,
      ubigeo_codigo: getFormString(formData, "ubigeo_codigo") || null,
      lugar: getFormString(formData, "lugar") || null,
      maps_url: getFormString(formData, "maps_url") || null,
      organizador: getFormString(formData, "organizador") || null,
      modalidad_ingreso: getFormString(formData, "modalidad_ingreso") || null,
      bases_url: getFormString(formData, "bases_url") || null,
      contacto_url: getFormString(formData, "contacto_url") || null,
      afiche_url: getFormString(formData, "afiche_url") || null,
      descripcion: getFormString(formData, "descripcion") || null,
    },
  );

  if (!result.ok) {
    return result;
  }

  revalidatePath("/admin/eventos");
  return { ok: true, data: { id: result.data.id } };
}

export async function updateEventoAction(
  id: string,
  formData: FormData,
): Promise<AdminActionResult<{ id: string }>> {
  const result = await executeUpdateEvento(
    getAppContainer(),
    await headers(),
    id,
    {
      slug: getFormString(formData, "slug") || null,
      titulo: getFormString(formData, "titulo"),
      tipo: parseEventoTipo(getFormString(formData, "tipo")),
      fecha_inicio_local: getFormString(formData, "fecha_inicio") || null,
      fecha_fin_local: getFormString(formData, "fecha_fin") || null,
      ubigeo_codigo: getFormString(formData, "ubigeo_codigo") || null,
      lugar: getFormString(formData, "lugar") || null,
      maps_url: getFormString(formData, "maps_url") || null,
      organizador: getFormString(formData, "organizador") || null,
      modalidad_ingreso: getFormString(formData, "modalidad_ingreso") || null,
      bases_url: getFormString(formData, "bases_url") || null,
      contacto_url: getFormString(formData, "contacto_url") || null,
      afiche_url: getFormString(formData, "afiche_url") || null,
      descripcion: getFormString(formData, "descripcion") || null,
    },
  );

  if (!result.ok) {
    return result;
  }

  revalidatePath("/admin/eventos");
  revalidatePath(`/admin/eventos/${id}`);
  return { ok: true, data: { id: result.data.id } };
}

export async function transitionEventoEstadoAction(
  id: string,
  rawTargetEstado: string,
): Promise<AdminActionResult<{ id: string; estado: EventoEstado }>> {
  const targetEstado = parseEventoEstado(rawTargetEstado);
  if (!targetEstado) {
    return {
      ok: false,
      errorCode: "INVALID_ESTADO",
      message: "Invalid target event status.",
      fieldErrors: { estado: "Invalid target event status." },
    };
  }

  const result = await executeTransitionEventoEstado(
    getAppContainer(),
    await headers(),
    id,
    targetEstado,
  );
  if (!result.ok) {
    return result;
  }

  revalidatePath("/admin/eventos");
  revalidatePath(`/admin/eventos/${id}`);
  return { ok: true, data: { id: result.data.id, estado: result.data.estado } };
}

export async function deleteEventoAction(
  id: string,
): Promise<AdminActionResult<{ id: string }>> {
  const result = await executeDeleteEvento(
    getAppContainer(),
    await headers(),
    id,
  );
  if (!result.ok) {
    return result;
  }

  revalidatePath("/admin/eventos");
  return result;
}

export async function createProductoraAction(
  formData: FormData,
): Promise<AdminActionResult<{ id: string }>> {
  const result = await executeCreateProductora(
    getAppContainer(),
    await headers(),
    {
      nombre: getFormString(formData, "nombre"),
      slug: getFormString(formData, "slug") || null,
      logo_url: getFormString(formData, "logo_url") || null,
      youtube_url: getFormString(formData, "youtube_url") || null,
      tiktok_url: getFormString(formData, "tiktok_url") || null,
      facebook_url: getFormString(formData, "facebook_url") || null,
      instagram_url: getFormString(formData, "instagram_url") || null,
    },
  );
  if (!result.ok) {
    return result;
  }

  revalidatePath("/admin/productoras");
  return { ok: true, data: { id: result.data.id } };
}

export async function updateProductoraAction(
  id: string,
  formData: FormData,
): Promise<AdminActionResult<{ id: string }>> {
  const result = await executeUpdateProductora(
    getAppContainer(),
    await headers(),
    id,
    {
      nombre: getFormString(formData, "nombre"),
      slug: getFormString(formData, "slug") || null,
      logo_url: getFormString(formData, "logo_url") || null,
      youtube_url: getFormString(formData, "youtube_url") || null,
      tiktok_url: getFormString(formData, "tiktok_url") || null,
      facebook_url: getFormString(formData, "facebook_url") || null,
      instagram_url: getFormString(formData, "instagram_url") || null,
    },
  );
  if (!result.ok) {
    return result;
  }

  revalidatePath("/admin/productoras");
  return { ok: true, data: { id: result.data.id } };
}

export async function deleteProductoraAction(
  id: string,
): Promise<AdminActionResult<{ id: string }>> {
  const result = await executeDeleteProductora(
    getAppContainer(),
    await headers(),
    id,
  );
  if (!result.ok) {
    return result;
  }

  revalidatePath("/admin/productoras");
  return result;
}

export async function assignCoberturaAction(
  eventoId: string,
  formData: FormData,
): Promise<AdminActionResult<{ id: string; tiene_en_vivo: boolean }>> {
  const plataforma = parsePlataforma(getFormString(formData, "plataforma"));
  const tipoCobertura = parseTipoCobertura(
    getFormString(formData, "tipo_cobertura"),
  );

  if (!plataforma) {
    return {
      ok: false,
      errorCode: "INVALID_PLATAFORMA",
      message: "Select a valid coverage platform.",
      fieldErrors: { plataforma: "Select a valid coverage platform." },
    };
  }
  if (!tipoCobertura) {
    return {
      ok: false,
      errorCode: "INVALID_TIPO_COBERTURA",
      message: "Select a valid coverage type.",
      fieldErrors: { tipo_cobertura: "Select a valid coverage type." },
    };
  }

  const result = await executeAssignCobertura(
    getAppContainer(),
    await headers(),
    {
      evento_id: eventoId,
      productora_id: getFormString(formData, "productora_id"),
      plataforma,
      tipo_cobertura: tipoCobertura,
      url: getFormString(formData, "url"),
    },
  );
  if (!result.ok) {
    return result;
  }

  revalidatePath(`/admin/eventos/${eventoId}`);
  revalidatePath("/admin/eventos");
  return {
    ok: true,
    data: {
      id: result.data.cobertura.id,
      tiene_en_vivo: result.data.tiene_en_vivo,
    },
  };
}

export async function unassignCoberturaAction(
  eventoId: string,
  coberturaId: string,
): Promise<AdminActionResult<{ removedId: string; tiene_en_vivo: boolean }>> {
  const result = await executeUnassignCobertura(
    getAppContainer(),
    await headers(),
    eventoId,
    coberturaId,
  );
  if (!result.ok) {
    return result;
  }

  revalidatePath(`/admin/eventos/${eventoId}`);
  revalidatePath("/admin/eventos");
  return result;
}
