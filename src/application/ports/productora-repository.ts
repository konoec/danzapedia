import type {
  CoberturaEvento,
  DomainResult,
  Evento,
  Productora,
  ProductoraInput,
} from "@/domain";

export interface ProductoraCoveredEvento {
  evento: Evento;
  coberturas: CoberturaEvento[];
  tiene_en_vivo: boolean;
}

export interface ProductoraPublicProfile {
  productora: Productora;
  proximos_eventos: ProductoraCoveredEvento[];
  eventos_pasados: ProductoraCoveredEvento[];
}

export interface ProductoraRepository {
  create(input: ProductoraInput): Promise<DomainResult<Productora>>;
  update(id: string, input: ProductoraInput): Promise<DomainResult<Productora>>;
  delete(id: string): Promise<DomainResult<{ id: string }>>;
  findById(id: string): Promise<Productora | null>;
  findBySlug(slug: string): Promise<Productora | null>;
  listAll(): Promise<Productora[]>;
  getPublicProfileBySlug(
    slug: string,
    now: Date,
  ): Promise<ProductoraPublicProfile | null>;
}
