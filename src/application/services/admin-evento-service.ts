import type {
  AdminEventosFilter,
  CreateEventoDraftInput,
  EventoDetail,
  EventoPublicSummary,
  EventoRepository,
  PaginatedResult,
  UpdateEventoInput,
} from "@/application/ports/evento-repository";
import {
  type DomainResult,
  type Evento,
  type EventoEstado,
  failSingle,
  ok,
} from "@/domain";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class AdminEventoService {
  constructor(private readonly eventoRepo: EventoRepository) {}

  async list(
    filter: AdminEventosFilter = {},
  ): Promise<PaginatedResult<EventoPublicSummary>> {
    return this.eventoRepo.listForAdmin(filter);
  }

  async getById(id: string): Promise<EventoDetail | null> {
    const trimmed = id.trim();
    if (!UUID_REGEX.test(trimmed)) {
      return null;
    }
    return this.eventoRepo.findById(trimmed);
  }

  async createDraft(
    input: CreateEventoDraftInput,
  ): Promise<DomainResult<Evento>> {
    return this.eventoRepo.createDraft(input);
  }

  async update(
    id: string,
    input: UpdateEventoInput,
  ): Promise<DomainResult<Evento>> {
    if (!id.trim()) {
      return failSingle("id", "INVALID_ID", "Evento ID is required.");
    }
    return this.eventoRepo.update(id.trim(), input);
  }

  async transitionEstado(
    id: string,
    targetEstado: EventoEstado,
  ): Promise<DomainResult<Evento>> {
    if (!id.trim()) {
      return failSingle("id", "INVALID_ID", "Evento ID is required.");
    }
    return this.eventoRepo.transitionEstado(id.trim(), targetEstado);
  }

  async remove(id: string): Promise<DomainResult<{ id: string }>> {
    const trimmed = id.trim();
    if (!trimmed) {
      return failSingle("id", "INVALID_ID", "Evento ID is required.");
    }
    const deleted = await this.eventoRepo.delete(trimmed);
    if (!deleted) {
      return failSingle("id", "NOT_FOUND", `Evento "${trimmed}" was not found.`);
    }
    return ok({ id: trimmed });
  }
}
