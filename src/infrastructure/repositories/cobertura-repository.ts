import { and, asc, eq } from "drizzle-orm";
import type {
  CoberturaRepository,
  CoberturaWithProductora,
} from "@/application/ports/cobertura-repository";
import {
  type CoberturaEvento,
  type CoberturaEventoInput,
  type DomainResult,
  failSingle,
  ok,
  validateCobertura,
} from "@/domain";
import type { AppDb } from "@/infrastructure/db/client";
import {
  getPgErrorInfo,
  PG_ERROR_FOREIGN_KEY_VIOLATION,
  PG_ERROR_UNIQUE_VIOLATION,
} from "@/infrastructure/db/pg-errors";
import { coberturasEvento, productoras } from "@/infrastructure/db/schema";
import { toCoberturaDomain, toProductoraDomain } from "./mappers";

export class DrizzleCoberturaRepository implements CoberturaRepository {
  constructor(private readonly db: AppDb) {}

  async add(
    input: Omit<CoberturaEventoInput, "id">,
  ): Promise<DomainResult<CoberturaEvento>> {
    const validated = validateCobertura(input);
    if (!validated.ok) {
      return validated;
    }

    try {
      const [inserted] = await this.db
        .insert(coberturasEvento)
        .values({
          evento_id: validated.value.evento_id,
          productora_id: validated.value.productora_id,
          plataforma: validated.value.plataforma,
          tipo_cobertura: validated.value.tipo_cobertura,
          url: validated.value.url,
        })
        .returning();

      if (!inserted) {
        return failSingle("cobertura", "PERSISTENCE_ERROR", "Insert returned no row.");
      }

      return ok(toCoberturaDomain(inserted));
    } catch (error) {
      const pgErr = getPgErrorInfo(error);
      if (pgErr.code === PG_ERROR_UNIQUE_VIOLATION) {
        return failSingle(
          "cobertura",
          "DUPLICATE_COBERTURA",
          "Coverage already exists for this event, productora, platform, and coverage type.",
        );
      }
      if (pgErr.code === PG_ERROR_FOREIGN_KEY_VIOLATION) {
        return failSingle(
          "cobertura",
          "NOT_FOUND",
          "Referenced evento or productora does not exist.",
        );
      }
      throw error;
    }
  }

  async remove(id: string): Promise<boolean> {
    const [deleted] = await this.db
      .delete(coberturasEvento)
      .where(eq(coberturasEvento.id, id))
      .returning({ id: coberturasEvento.id });
    return Boolean(deleted);
  }

  async listByEventoId(eventoId: string): Promise<CoberturaWithProductora[]> {
    const rows = await this.db
      .select({
        cobertura: coberturasEvento,
        productora: productoras,
      })
      .from(coberturasEvento)
      .innerJoin(
        productoras,
        eq(coberturasEvento.productora_id, productoras.id),
      )
      .where(eq(coberturasEvento.evento_id, eventoId))
      .orderBy(
        asc(coberturasEvento.tipo_cobertura),
        asc(productoras.nombre),
        asc(coberturasEvento.plataforma),
      );

    return rows.map((row) => ({
      cobertura: toCoberturaDomain(row.cobertura),
      productora: toProductoraDomain(row.productora),
    }));
  }

  async listByProductoraId(productoraId: string): Promise<CoberturaEvento[]> {
    const rows = await this.db
      .select()
      .from(coberturasEvento)
      .where(eq(coberturasEvento.productora_id, productoraId))
      .orderBy(asc(coberturasEvento.created_at));
    return rows.map(toCoberturaDomain);
  }

  async hasEnVivo(eventoId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: coberturasEvento.id })
      .from(coberturasEvento)
      .where(
        and(
          eq(coberturasEvento.evento_id, eventoId),
          eq(coberturasEvento.tipo_cobertura, "EN_VIVO"),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }
}
