import {
  and,
  asc,
  count,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  type SQL,
} from "drizzle-orm";
import type {
  AdminEventosFilter,
  CreateEventoDraftInput,
  EventoDetail,
  EventoPublicSummary,
  EventoRepository,
  PaginatedResult,
  PublicEventosFilter,
  UpdateEventoInput,
} from "@/application/ports/evento-repository";
import type {
  UbigeoLocation,
  UbigeoRepository,
} from "@/application/ports/ubigeo-repository";
import {
  computeTieneEnVivo,
  type DateRange,
  type DomainResult,
  type Evento,
  type EventoEstado,
  failSingle,
  generateSlug,
  getMonthRange,
  getQuickDateRange,
  isEventoPubliclyVisible,
  ok,
  transitionEventoEstado,
  validateEventoDraft,
  validateEventoForPublication,
} from "@/domain";
import type { AppDb } from "@/infrastructure/db/client";
import {
  getPgErrorInfo,
  PG_ERROR_FOREIGN_KEY_VIOLATION,
  PG_ERROR_UNIQUE_VIOLATION,
} from "@/infrastructure/db/pg-errors";
import {
  coberturasEvento,
  eventos,
  ubigeoDepartamentos,
  ubigeoDistritos,
  ubigeoProvincias,
} from "@/infrastructure/db/schema";
import { DrizzleCoberturaRepository } from "./cobertura-repository";
import { toCoberturaDomain, toEventoDomain } from "./mappers";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function normalizeOptionalText(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function escapeIlikePattern(query: string): string {
  return query.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function normalizePagination(
  page?: number,
  pageSize?: number,
): { page: number; pageSize: number; offset: number } {
  const safePage =
    typeof page === "number" && Number.isFinite(page) && page >= 1
      ? Math.floor(page)
      : 1;
  const safePageSize =
    typeof pageSize === "number" && Number.isFinite(pageSize) && pageSize >= 1
      ? Math.min(Math.floor(pageSize), MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;

  return {
    page: safePage,
    pageSize: safePageSize,
    offset: (safePage - 1) * safePageSize,
  };
}

function buildLocationFromJoin(row: {
  distrito: typeof ubigeoDistritos.$inferSelect | null;
  provincia: typeof ubigeoProvincias.$inferSelect | null;
  departamento: typeof ubigeoDepartamentos.$inferSelect | null;
}): UbigeoLocation | null {
  if (!row.distrito || !row.provincia || !row.departamento) {
    return null;
  }

  const depCodigo = row.departamento.codigo.trim();
  const provCodigo = row.provincia.codigo.trim();
  const distCodigo = row.distrito.codigo.trim();

  return {
    departamento: {
      codigo: depCodigo,
      nombre: row.departamento.nombre,
    },
    provincia: {
      codigo: provCodigo,
      departamento_codigo: depCodigo,
      nombre: row.provincia.nombre,
    },
    distrito: {
      codigo: distCodigo,
      provincia_codigo: provCodigo,
      departamento_codigo: depCodigo,
      nombre: row.distrito.nombre,
    },
  };
}

export class DrizzleEventoRepository implements EventoRepository {
  private readonly coberturaRepo: DrizzleCoberturaRepository;

  constructor(
    private readonly db: AppDb,
    private readonly ubigeoRepo: UbigeoRepository,
  ) {
    this.coberturaRepo = new DrizzleCoberturaRepository(db);
  }

  async createDraft(
    input: CreateEventoDraftInput,
  ): Promise<DomainResult<Evento>> {
    const catalog = await this.ubigeoRepo.loadDomainCatalog();
    const validated = validateEventoDraft(input, catalog);
    if (!validated.ok) {
      return validated;
    }

    const slugSource =
      typeof input.slug === "string" && input.slug.trim().length > 0
        ? input.slug
        : input.titulo;
    const slug = generateSlug(slugSource);
    if (!slug) {
      return failSingle("slug", "INVALID_SLUG", "Unable to generate valid slug.");
    }

    try {
      const [inserted] = await this.db
        .insert(eventos)
        .values({
          slug,
          titulo: input.titulo.trim(),
          tipo: input.tipo,
          estado: "BORRADOR",
          fecha_inicio: input.fecha_inicio ?? null,
          fecha_fin: input.fecha_fin ?? null,
          ubigeo_codigo: normalizeOptionalText(input.ubigeo_codigo),
          lugar: normalizeOptionalText(input.lugar),
          maps_url: normalizeOptionalText(input.maps_url),
          organizador: normalizeOptionalText(input.organizador),
          modalidad_ingreso: normalizeOptionalText(input.modalidad_ingreso),
          bases_url: normalizeOptionalText(input.bases_url),
          contacto_url: normalizeOptionalText(input.contacto_url),
          afiche_url: normalizeOptionalText(input.afiche_url),
          descripcion: normalizeOptionalText(input.descripcion),
        })
        .returning();

      if (!inserted) {
        return failSingle("evento", "PERSISTENCE_ERROR", "Insert returned no row.");
      }

      return ok(toEventoDomain(inserted));
    } catch (error) {
      const pgErr = getPgErrorInfo(error);
      if (pgErr.code === PG_ERROR_UNIQUE_VIOLATION) {
        return failSingle(
          "slug",
          "DUPLICATE_SLUG",
          `An event with slug "${slug}" already exists.`,
        );
      }
      if (pgErr.code === PG_ERROR_FOREIGN_KEY_VIOLATION) {
        return failSingle(
          "ubigeo_codigo",
          "UBIGEO_NOT_FOUND",
          "Referenced UBIGEO district does not exist.",
        );
      }
      throw error;
    }
  }

  async update(
    id: string,
    input: UpdateEventoInput,
  ): Promise<DomainResult<Evento>> {
    const existingRows = await this.db
      .select()
      .from(eventos)
      .where(eq(eventos.id, id))
      .limit(1);

    const existingRow = existingRows[0];
    if (!existingRow) {
      return failSingle("id", "NOT_FOUND", `Evento "${id}" was not found.`);
    }

    const catalog = await this.ubigeoRepo.loadDomainCatalog();
    const validation = isEventoPubliclyVisible(existingRow.estado)
      ? validateEventoForPublication(input, catalog)
      : validateEventoDraft(input, catalog);

    if (!validation.ok) {
      return validation;
    }

    const slug =
      input.slug !== undefined && input.slug !== null && input.slug.trim() !== ""
        ? generateSlug(input.slug)
        : existingRow.slug;

    if (!slug) {
      return failSingle("slug", "INVALID_SLUG", "Unable to generate valid slug.");
    }

    try {
      const [updated] = await this.db
        .update(eventos)
        .set({
          slug,
          titulo: input.titulo.trim(),
          tipo: input.tipo,
          fecha_inicio: input.fecha_inicio ?? null,
          fecha_fin: input.fecha_fin ?? null,
          ubigeo_codigo: normalizeOptionalText(input.ubigeo_codigo),
          lugar: normalizeOptionalText(input.lugar),
          maps_url: normalizeOptionalText(input.maps_url),
          organizador: normalizeOptionalText(input.organizador),
          modalidad_ingreso: normalizeOptionalText(input.modalidad_ingreso),
          bases_url: normalizeOptionalText(input.bases_url),
          contacto_url: normalizeOptionalText(input.contacto_url),
          afiche_url: normalizeOptionalText(input.afiche_url),
          descripcion: normalizeOptionalText(input.descripcion),
          updated_at: new Date(),
        })
        .where(eq(eventos.id, id))
        .returning();

      if (!updated) {
        return failSingle("id", "NOT_FOUND", `Evento "${id}" was not found.`);
      }

      return ok(toEventoDomain(updated));
    } catch (error) {
      const pgErr = getPgErrorInfo(error);
      if (pgErr.code === PG_ERROR_UNIQUE_VIOLATION) {
        return failSingle(
          "slug",
          "DUPLICATE_SLUG",
          `An event with slug "${slug}" already exists.`,
        );
      }
      throw error;
    }
  }

  async transitionEstado(
    id: string,
    targetEstado: EventoEstado,
  ): Promise<DomainResult<Evento>> {
    const existingRows = await this.db
      .select()
      .from(eventos)
      .where(eq(eventos.id, id))
      .limit(1);

    const existingRow = existingRows[0];
    if (!existingRow) {
      return failSingle("id", "NOT_FOUND", `Evento "${id}" was not found.`);
    }

    const catalog = await this.ubigeoRepo.loadDomainCatalog();
    const transition = transitionEventoEstado(
      toEventoDomain(existingRow),
      targetEstado,
      catalog,
    );

    if (!transition.ok) {
      return transition;
    }

    const [updated] = await this.db
      .update(eventos)
      .set({
        estado: transition.value.estado,
        updated_at: new Date(),
      })
      .where(eq(eventos.id, id))
      .returning();

    if (!updated) {
      return failSingle("id", "NOT_FOUND", `Evento "${id}" was not found.`);
    }

    return ok(toEventoDomain(updated));
  }

  async delete(id: string): Promise<boolean> {
    const [deleted] = await this.db
      .delete(eventos)
      .where(eq(eventos.id, id))
      .returning({ id: eventos.id });
    return Boolean(deleted);
  }

  async findById(id: string): Promise<EventoDetail | null> {
    return this.findDetailWhere(eq(eventos.id, id));
  }

  async findPublicBySlug(slug: string): Promise<EventoDetail | null> {
    return this.findDetailWhere(
      and(
        eq(eventos.slug, slug.trim()),
        inArray(eventos.estado, ["PUBLICADO", "CANCELADO"]),
      )!,
    );
  }

  async listForAdmin(
    filter: AdminEventosFilter = {},
  ): Promise<PaginatedResult<EventoPublicSummary>> {
    const conditions: SQL[] = [];
    if (filter.estado) {
      conditions.push(eq(eventos.estado, filter.estado));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    return this.executePaginatedSummaryQuery(
      whereClause,
      filter.page,
      filter.page_size,
    );
  }

  async listPublic(
    filter: PublicEventosFilter = {},
  ): Promise<DomainResult<PaginatedResult<EventoPublicSummary>>> {
    let activeRange: DateRange | undefined = filter.dateRange;

    if (filter.mes !== undefined) {
      const monthRange = getMonthRange(filter.mes);
      if (!monthRange.ok) {
        return monthRange;
      }
      activeRange = monthRange.value;
    }

    const conditions: SQL[] = [
      inArray(eventos.estado, ["PUBLICADO", "CANCELADO"]),
      isNotNull(eventos.fecha_inicio),
    ];

    const departamentoCodigo = normalizeOptionalText(filter.departamento_codigo);
    const provinciaCodigo = normalizeOptionalText(filter.provincia_codigo);
    const distritoCodigo = normalizeOptionalText(filter.distrito_codigo);

    if (departamentoCodigo) {
      conditions.push(
        eq(ubigeoDistritos.departamento_codigo, departamentoCodigo),
      );
    }
    if (provinciaCodigo) {
      conditions.push(eq(ubigeoDistritos.provincia_codigo, provinciaCodigo));
    }
    if (distritoCodigo) {
      conditions.push(eq(ubigeoDistritos.codigo, distritoCodigo));
    }

    if (filter.tipo) {
      conditions.push(eq(eventos.tipo, filter.tipo));
    }

    if (activeRange) {
      const overlapCondition = or(
        and(
          isNull(eventos.fecha_fin),
          gte(eventos.fecha_inicio, activeRange.start),
          lt(eventos.fecha_inicio, activeRange.endExclusive),
        ),
        and(
          isNotNull(eventos.fecha_fin),
          lt(eventos.fecha_inicio, activeRange.endExclusive),
          gte(eventos.fecha_fin, activeRange.start),
        ),
      );
      if (overlapCondition) {
        conditions.push(overlapCondition);
      }
    } else if (!filter.include_past) {
      const now = filter.now ?? new Date();
      const startOfLimaToday = getQuickDateRange("HOY", now).start;
      const upcomingCondition = or(
        and(isNull(eventos.fecha_fin), gte(eventos.fecha_inicio, startOfLimaToday)),
        and(isNotNull(eventos.fecha_fin), gte(eventos.fecha_fin, now)),
      );
      if (upcomingCondition) {
        conditions.push(upcomingCondition);
      }
    }

    if (filter.solo_en_vivo) {
      conditions.push(
        exists(
          this.db
            .select({ id: coberturasEvento.id })
            .from(coberturasEvento)
            .where(
              and(
                eq(coberturasEvento.evento_id, eventos.id),
                eq(coberturasEvento.tipo_cobertura, "EN_VIVO"),
              ),
            ),
        ),
      );
    }

    const searchText = normalizeOptionalText(filter.query);
    if (searchText) {
      const pattern = `%${escapeIlikePattern(searchText)}%`;
      const textCondition = or(
        ilike(eventos.titulo, pattern),
        ilike(eventos.lugar, pattern),
        ilike(eventos.organizador, pattern),
      );
      if (textCondition) {
        conditions.push(textCondition);
      }
    }

    const result = await this.executePaginatedSummaryQuery(
      and(...conditions),
      filter.page,
      filter.page_size,
    );

    return ok(result);
  }

  private async findDetailWhere(whereClause: SQL): Promise<EventoDetail | null> {
    const rows = await this.db
      .select({
        evento: eventos,
        distrito: ubigeoDistritos,
        provincia: ubigeoProvincias,
        departamento: ubigeoDepartamentos,
      })
      .from(eventos)
      .leftJoin(ubigeoDistritos, eq(eventos.ubigeo_codigo, ubigeoDistritos.codigo))
      .leftJoin(
        ubigeoProvincias,
        eq(ubigeoDistritos.provincia_codigo, ubigeoProvincias.codigo),
      )
      .leftJoin(
        ubigeoDepartamentos,
        eq(ubigeoDistritos.departamento_codigo, ubigeoDepartamentos.codigo),
      )
      .where(whereClause)
      .limit(1);

    const row = rows[0];
    if (!row) {
      return null;
    }

    const coberturas = await this.coberturaRepo.listByEventoId(row.evento.id);
    return {
      evento: toEventoDomain(row.evento),
      ubicacion: buildLocationFromJoin(row),
      coberturas,
      tiene_en_vivo: computeTieneEnVivo(coberturas.map((item) => item.cobertura)),
    };
  }

  private async executePaginatedSummaryQuery(
    whereClause: SQL | undefined,
    page?: number,
    pageSize?: number,
  ): Promise<PaginatedResult<EventoPublicSummary>> {
    const pagination = normalizePagination(page, pageSize);

    const countRows = await this.db
      .select({ total: count() })
      .from(eventos)
      .leftJoin(ubigeoDistritos, eq(eventos.ubigeo_codigo, ubigeoDistritos.codigo))
      .where(whereClause);

    const total = Number(countRows[0]?.total ?? 0);
    const totalPages = total === 0 ? 0 : Math.ceil(total / pagination.pageSize);

    if (total === 0) {
      return {
        items: [],
        total: 0,
        page: pagination.page,
        page_size: pagination.pageSize,
        total_pages: 0,
      };
    }

    const rows = await this.db
      .select({
        evento: eventos,
        distrito: ubigeoDistritos,
        provincia: ubigeoProvincias,
        departamento: ubigeoDepartamentos,
      })
      .from(eventos)
      .leftJoin(ubigeoDistritos, eq(eventos.ubigeo_codigo, ubigeoDistritos.codigo))
      .leftJoin(
        ubigeoProvincias,
        eq(ubigeoDistritos.provincia_codigo, ubigeoProvincias.codigo),
      )
      .leftJoin(
        ubigeoDepartamentos,
        eq(ubigeoDistritos.departamento_codigo, ubigeoDepartamentos.codigo),
      )
      .where(whereClause)
      .orderBy(asc(eventos.fecha_inicio), asc(eventos.id))
      .limit(pagination.pageSize)
      .offset(pagination.offset);

    const eventIds = rows.map((row) => row.evento.id);
    const coberturaRows =
      eventIds.length > 0
        ? await this.db
            .select()
            .from(coberturasEvento)
            .where(inArray(coberturasEvento.evento_id, eventIds))
        : [];

    const coberturasByEvento = new Map<
      string,
      ReturnType<typeof toCoberturaDomain>[]
    >();
    for (const cRow of coberturaRows) {
      const domainCobertura = toCoberturaDomain(cRow);
      const list = coberturasByEvento.get(domainCobertura.evento_id);
      if (list) {
        list.push(domainCobertura);
      } else {
        coberturasByEvento.set(domainCobertura.evento_id, [domainCobertura]);
      }
    }

    const items: EventoPublicSummary[] = rows.map((row) => {
      const ev = toEventoDomain(row.evento);
      const evCoberturas = coberturasByEvento.get(ev.id) ?? [];
      return {
        evento: ev,
        ubicacion: buildLocationFromJoin(row),
        tiene_en_vivo: computeTieneEnVivo(evCoberturas),
        coberturas_count: evCoberturas.length,
      };
    });

    return {
      items,
      total,
      page: pagination.page,
      page_size: pagination.pageSize,
      total_pages: totalPages,
    };
  }
}
