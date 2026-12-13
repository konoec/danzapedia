import type {
  CoberturaEvento,
  CoberturaEventoInput,
  DomainResult,
  Productora,
} from "@/domain";

export interface CoberturaWithProductora {
  cobertura: CoberturaEvento;
  productora: Productora;
}

export interface CoberturaRepository {
  add(
    input: Omit<CoberturaEventoInput, "id">,
  ): Promise<DomainResult<CoberturaEvento>>;
  remove(id: string): Promise<boolean>;
  listByEventoId(eventoId: string): Promise<CoberturaWithProductora[]>;
  listByProductoraId(productoraId: string): Promise<CoberturaEvento[]>;
  hasEnVivo(eventoId: string): Promise<boolean>;
}
