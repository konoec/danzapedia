import type { ProductoraRepository } from "@/application/ports/productora-repository";
import {
  type DomainResult,
  failSingle,
  type Productora,
  type ProductoraInput,
} from "@/domain";

export class AdminProductoraService {
  constructor(private readonly productoraRepo: ProductoraRepository) {}

  async listAll(): Promise<Productora[]> {
    return this.productoraRepo.listAll();
  }

  async getById(id: string): Promise<Productora | null> {
    if (!id.trim()) {
      return null;
    }
    return this.productoraRepo.findById(id.trim());
  }

  async create(input: ProductoraInput): Promise<DomainResult<Productora>> {
    return this.productoraRepo.create(input);
  }

  async update(
    id: string,
    input: ProductoraInput,
  ): Promise<DomainResult<Productora>> {
    const trimmed = id.trim();
    if (!trimmed) {
      return failSingle("id", "INVALID_ID", "Productora ID is required.");
    }
    return this.productoraRepo.update(trimmed, input);
  }

  async remove(id: string): Promise<DomainResult<{ id: string }>> {
    const trimmed = id.trim();
    if (!trimmed) {
      return failSingle("id", "INVALID_ID", "Productora ID is required.");
    }
    return this.productoraRepo.delete(trimmed);
  }
}
