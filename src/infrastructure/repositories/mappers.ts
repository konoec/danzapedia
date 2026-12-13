import type { CoberturaEvento, Evento, Productora } from "@/domain";
import type {
  coberturasEvento,
  eventos,
  productoras,
} from "@/infrastructure/db/schema";

export type EventoRow = typeof eventos.$inferSelect;
export type ProductoraRow = typeof productoras.$inferSelect;
export type CoberturaRow = typeof coberturasEvento.$inferSelect;

export function toEventoDomain(row: EventoRow): Evento {
  return {
    id: row.id,
    slug: row.slug,
    titulo: row.titulo,
    tipo: row.tipo,
    estado: row.estado,
    fecha_inicio: row.fecha_inicio,
    fecha_fin: row.fecha_fin,
    ubigeo_codigo: row.ubigeo_codigo ? row.ubigeo_codigo.trim() : null,
    lugar: row.lugar,
    maps_url: row.maps_url,
    organizador: row.organizador,
    modalidad_ingreso: row.modalidad_ingreso,
    bases_url: row.bases_url,
    contacto_url: row.contacto_url,
    afiche_url: row.afiche_url,
    descripcion: row.descripcion,
  };
}

export function toProductoraDomain(row: ProductoraRow): Productora {
  return {
    id: row.id,
    slug: row.slug,
    nombre: row.nombre,
    logo_url: row.logo_url,
    youtube_url: row.youtube_url,
    tiktok_url: row.tiktok_url,
    facebook_url: row.facebook_url,
    instagram_url: row.instagram_url,
  };
}

export function toCoberturaDomain(row: CoberturaRow): CoberturaEvento {
  return {
    id: row.id,
    evento_id: row.evento_id,
    productora_id: row.productora_id,
    plataforma: row.plataforma,
    tipo_cobertura: row.tipo_cobertura,
    url: row.url,
  };
}
