import { and, asc, eq, inArray } from "drizzle-orm";
import type {
  ProductoraCoveredEvento,
  ProductoraPublicProfile,
  ProductoraRepository,
} from "@/application/ports/productora-repository";
import {
  computeTieneEnVivo,
  type DomainResult,
  type Evento,
  failSingle,
  isEventPast,
  ok,
  type Productora,
  type ProductoraInput,
  validateProductora,
} from "@/domain";
import type { AppDb } from "@/infrastructure/db/client";
import {
  getPgErrorInfo,
  PG_ERROR_FOREIGN_KEY_VIOLATION,
  PG_ERROR_RESTRICT_VIOLATION,
  PG_ERROR_UNIQUE_VIOLATION,
} from "@/infrastructure/db/pg-errors";
import {
  coberturasEvento,
  eventos,
  productoras,
} from "@/infrastructure/db/schema";
import {
  toCoberturaDomain,
  toEventoDomain,
  toProductoraDomain,
} from "./mappers";

export class DrizzleProductoraRepository implements ProductoraRepository {
  constructor(private readonly db: AppDb) {}

  async create(input: ProductoraInput): Promise<DomainResult<Productora>> {
    const validated = validateProductora(input);
    if (!validated.ok) {
      return validated;
    }

    try {
      const [inserted] = await this.db
        .insert(productoras)
        .values({
          nombre: validated.value.nombre,
          slug: validated.value.slug,
          logo_url: validated.value.logo_url,
          youtube_url: validated.value.youtube_url,
          tiktok_url: validated.value.tiktok_url,
          facebook_url: validated.value.facebook_url,
          instagram_url: validated.value.instagram_url,
        })
        .returning();

      if (!inserted) {
        return failSingle("productora", "PERSISTENCE_ERROR", "Insert returned no row.");
      }

      return ok(toProductoraDomain(inserted));
    } catch (error) {
      const pgErr = getPgErrorInfo(error);
      if (pgErr.code === PG_ERROR_UNIQUE_VIOLATION) {
        return failSingle(
          "slug",
          "DUPLICATE_SLUG",
          `A productora with slug "${validated.value.slug}" already exists.`,
        );
      }
      throw error;
    }
  }

  async update(
    id: string,
    input: ProductoraInput,
  ): Promise<DomainResult<Productora>> {
    const validated = validateProductora(input);
    if (!validated.ok) {
      return validated;
    }

    try {
      const [updated] = await this.db
        .update(productoras)
        .set({
          nombre: validated.value.nombre,
          slug: validated.value.slug,
          logo_url: validated.value.logo_url,
          youtube_url: validated.value.youtube_url,
          tiktok_url: validated.value.tiktok_url,
          facebook_url: validated.value.facebook_url,
          instagram_url: validated.value.instagram_url,
          updated_at: new Date(),
        })
        .where(eq(productoras.id, id))
        .returning();

      if (!updated) {
        return failSingle("id", "NOT_FOUND", `Productora "${id}" was not found.`);
      }

      return ok(toProductoraDomain(updated));
    } catch (error) {
      const pgErr = getPgErrorInfo(error);
      if (pgErr.code === PG_ERROR_UNIQUE_VIOLATION) {
        return failSingle(
          "slug",
          "DUPLICATE_SLUG",
          `A productora with slug "${validated.value.slug}" already exists.`,
        );
      }
      throw error;
    }
  }

  async delete(id: string): Promise<DomainResult<{ id: string }>> {
    try {
      const [deleted] = await this.db
        .delete(productoras)
        .where(eq(productoras.id, id))
        .returning({ id: productoras.id });

      if (!deleted) {
        return failSingle("id", "NOT_FOUND", `Productora "${id}" was not found.`);
      }

      return ok({ id: deleted.id });
    } catch (error) {
      const pgErr = getPgErrorInfo(error);
      if (
        pgErr.code === PG_ERROR_RESTRICT_VIOLATION ||
        pgErr.code === PG_ERROR_FOREIGN_KEY_VIOLATION
      ) {
        return failSingle(
          "id",
          "PRODUCTORA_IN_USE",
          "Cannot delete productora because it is referenced by event coverages.",
        );
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Productora | null> {
    const rows = await this.db
      .select()
      .from(productoras)
      .where(eq(productoras.id, id))
      .limit(1);
    return rows[0] ? toProductoraDomain(rows[0]) : null;
  }

  async findBySlug(slug: string): Promise<Productora | null> {
    const rows = await this.db
      .select()
      .from(productoras)
      .where(eq(productoras.slug, slug.trim()))
      .limit(1);
    return rows[0] ? toProductoraDomain(rows[0]) : null;
  }

  async listAll(): Promise<Productora[]> {
    const rows = await this.db
      .select()
      .from(productoras)
      .orderBy(asc(productoras.nombre), asc(productoras.slug));
    return rows.map(toProductoraDomain);
  }

  async getPublicProfileBySlug(
    slug: string,
    now: Date,
  ): Promise<ProductoraPublicProfile | null> {
    const productora = await this.findBySlug(slug);
    if (!productora) {
      return null;
    }

    const rows = await this.db
      .select({
        evento: eventos,
        cobertura: coberturasEvento,
      })
      .from(coberturasEvento)
      .innerJoin(eventos, eq(coberturasEvento.evento_id, eventos.id))
      .where(
        and(
          eq(coberturasEvento.productora_id, productora.id),
          inArray(eventos.estado, ["PUBLICADO", "CANCELADO"]),
        ),
      )
      .orderBy(asc(eventos.fecha_inicio), asc(eventos.id));

    const grouped = new Map<
      string,
      { evento: Evento; coberturas: ReturnType<typeof toCoberturaDomain>[] }
    >();

    for (const row of rows) {
      const ev = toEventoDomain(row.evento);
      if (!ev.fecha_inicio) {
        continue;
      }
      const existing = grouped.get(ev.id);
      const cobertura = toCoberturaDomain(row.cobertura);
      if (existing) {
        existing.coberturas.push(cobertura);
      } else {
        grouped.set(ev.id, { evento: ev, coberturas: [cobertura] });
      }
    }

    const proximos: ProductoraCoveredEvento[] = [];
    const pasados: ProductoraCoveredEvento[] = [];

    for (const entry of grouped.values()) {
      const item: ProductoraCoveredEvento = {
        evento: entry.evento,
        coberturas: entry.coberturas,
        tiene_en_vivo: computeTieneEnVivo(entry.coberturas),
      };

      const isPast = isEventPast(
        {
          fecha_inicio: entry.evento.fecha_inicio!,
          fecha_fin: entry.evento.fecha_fin,
        },
        now,
      );

      if (isPast) {
        pasados.push(item);
      } else {
        proximos.push(item);
      }
    }

    proximos.sort(
      (a, b) =>
        a.evento.fecha_inicio!.getTime() - b.evento.fecha_inicio!.getTime() ||
        a.evento.id.localeCompare(b.evento.id),
    );
    pasados.sort(
      (a, b) =>
        b.evento.fecha_inicio!.getTime() - a.evento.fecha_inicio!.getTime() ||
        a.evento.id.localeCompare(b.evento.id),
    );

    return {
      productora,
      proximos_eventos: proximos,
      eventos_pasados: pasados,
    };
  }
}
