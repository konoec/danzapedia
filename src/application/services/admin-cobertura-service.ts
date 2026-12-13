import type {
  CoberturaRepository,
  CoberturaWithProductora,
} from "@/application/ports/cobertura-repository";
import type { EventoRepository } from "@/application/ports/evento-repository";
import type { ProductoraRepository } from "@/application/ports/productora-repository";
import {
  type CoberturaEvento,
  type CoberturaEventoInput,
  type DomainResult,
  failSingle,
  ok,
} from "@/domain";

export interface AssignCoberturaResult {
  cobertura: CoberturaEvento;
  tiene_en_vivo: boolean;
}

export interface UnassignCoberturaResult {
  removedId: string;
  tiene_en_vivo: boolean;
}

export class AdminCoberturaService {
  constructor(
    private readonly coberturaRepo: CoberturaRepository,
    private readonly eventoRepo: EventoRepository,
    private readonly productoraRepo: ProductoraRepository,
  ) {}

  async listByEventoId(eventoId: string): Promise<CoberturaWithProductora[]> {
    if (!eventoId.trim()) {
      return [];
    }
    return this.coberturaRepo.listByEventoId(eventoId.trim());
  }

  async assign(
    input: Omit<CoberturaEventoInput, "id">,
  ): Promise<DomainResult<AssignCoberturaResult>> {
    const eventoId = input.evento_id.trim();
    const productoraId = input.productora_id.trim();

    const [evento, productora] = await Promise.all([
      eventoId ? this.eventoRepo.findById(eventoId) : Promise.resolve(null),
      productoraId
        ? this.productoraRepo.findById(productoraId)
        : Promise.resolve(null),
    ]);

    if (!evento) {
      return failSingle(
        "evento_id",
        "NOT_FOUND",
        `Evento "${eventoId}" was not found.`,
      );
    }

    if (!productora) {
      return failSingle(
        "productora_id",
        "NOT_FOUND",
        `Productora "${productoraId}" was not found.`,
      );
    }

    const added = await this.coberturaRepo.add({
      ...input,
      evento_id: eventoId,
      productora_id: productoraId,
    });
    if (!added.ok) {
      return added;
    }

    const tieneEnVivo = await this.coberturaRepo.hasEnVivo(eventoId);
    return ok({
      cobertura: added.value,
      tiene_en_vivo: tieneEnVivo,
    });
  }

  async unassign(
    eventoId: string,
    coberturaId: string,
  ): Promise<DomainResult<UnassignCoberturaResult>> {
    const trimmedEventoId = eventoId.trim();
    const trimmedCoberturaId = coberturaId.trim();

    if (!trimmedEventoId || !trimmedCoberturaId) {
      return failSingle(
        "id",
        "INVALID_ID",
        "Evento ID and Cobertura ID are required.",
      );
    }

    const existing = await this.coberturaRepo.listByEventoId(trimmedEventoId);
    const owned = existing.some(
      (item) => item.cobertura.id === trimmedCoberturaId,
    );
    if (!owned) {
      return failSingle(
        "id",
        "NOT_FOUND",
        `Cobertura "${trimmedCoberturaId}" does not belong to evento "${trimmedEventoId}".`,
      );
    }

    const removed = await this.coberturaRepo.remove(trimmedCoberturaId);
    if (!removed) {
      return failSingle(
        "id",
        "NOT_FOUND",
        `Cobertura "${trimmedCoberturaId}" was not found.`,
      );
    }

    const tieneEnVivo = await this.coberturaRepo.hasEnVivo(trimmedEventoId);
    return ok({
      removedId: trimmedCoberturaId,
      tiene_en_vivo: tieneEnVivo,
    });
  }
}
