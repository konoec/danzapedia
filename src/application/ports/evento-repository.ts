import type {
  DateRange,
  DomainResult,
  Evento,
  EventoDraftInput,
  EventoEstado,
  EventoTipo,
} from "@/domain";
import type { CoberturaWithProductora } from "./cobertura-repository";
import type { UbigeoLocation } from "./ubigeo-repository";

export interface CreateEventoDraftInput extends EventoDraftInput {
  slug?: string | null;
}

export interface UpdateEventoInput extends EventoDraftInput {
  slug?: string | null;
}

export interface EventoPublicSummary {
  evento: Evento;
  ubicacion: UbigeoLocation | null;
  tiene_en_vivo: boolean;
  coberturas_count: number;
}

export interface EventoDetail {
  evento: Evento;
  ubicacion: UbigeoLocation | null;
  coberturas: CoberturaWithProductora[];
  tiene_en_vivo: boolean;
}

export interface PublicEventosFilter {
  departamento_codigo?: string;
  provincia_codigo?: string;
  distrito_codigo?: string;
  tipo?: EventoTipo;
  mes?: string;
  dateRange?: DateRange;
  solo_en_vivo?: boolean;
  query?: string;
  include_past?: boolean;
  now?: Date;
  page?: number;
  page_size?: number;
}

export interface AdminEventosFilter {
  estado?: EventoEstado;
  page?: number;
  page_size?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface EventoRepository {
  createDraft(input: CreateEventoDraftInput): Promise<DomainResult<Evento>>;
  update(id: string, input: UpdateEventoInput): Promise<DomainResult<Evento>>;
  transitionEstado(
    id: string,
    targetEstado: EventoEstado,
  ): Promise<DomainResult<Evento>>;
  delete(id: string): Promise<boolean>;
  findById(id: string): Promise<EventoDetail | null>;
  findPublicBySlug(slug: string): Promise<EventoDetail | null>;
  listForAdmin(
    filter?: AdminEventosFilter,
  ): Promise<PaginatedResult<EventoPublicSummary>>;
  listPublic(
    filter?: PublicEventosFilter,
  ): Promise<DomainResult<PaginatedResult<EventoPublicSummary>>>;
}
