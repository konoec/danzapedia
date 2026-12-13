import { asc, eq } from "drizzle-orm";
import type {
  UbigeoLocation,
  UbigeoRepository,
} from "@/application/ports/ubigeo-repository";
import {
  createUbigeoCatalog,
  type UbigeoCatalog,
  type UbigeoDepartamento,
  type UbigeoDistrito,
  type UbigeoProvincia,
} from "@/domain";
import type { AppDb } from "@/infrastructure/db/client";
import {
  ubigeoDepartamentos,
  ubigeoDistritos,
  ubigeoProvincias,
} from "@/infrastructure/db/schema";

export class DrizzleUbigeoRepository implements UbigeoRepository {
  constructor(private readonly db: AppDb) {}

  async listDepartamentos(): Promise<UbigeoDepartamento[]> {
    const rows = await this.db
      .select({
        codigo: ubigeoDepartamentos.codigo,
        nombre: ubigeoDepartamentos.nombre,
      })
      .from(ubigeoDepartamentos)
      .orderBy(asc(ubigeoDepartamentos.nombre), asc(ubigeoDepartamentos.codigo));

    return rows.map((row) => ({
      codigo: row.codigo.trim(),
      nombre: row.nombre,
    }));
  }

  async listProvinciasByDepartamento(
    departamentoCodigo: string,
  ): Promise<UbigeoProvincia[]> {
    const rows = await this.db
      .select({
        codigo: ubigeoProvincias.codigo,
        departamento_codigo: ubigeoProvincias.departamento_codigo,
        nombre: ubigeoProvincias.nombre,
      })
      .from(ubigeoProvincias)
      .where(eq(ubigeoProvincias.departamento_codigo, departamentoCodigo.trim()))
      .orderBy(asc(ubigeoProvincias.nombre), asc(ubigeoProvincias.codigo));

    return rows.map((row) => ({
      codigo: row.codigo.trim(),
      departamento_codigo: row.departamento_codigo.trim(),
      nombre: row.nombre,
    }));
  }

  async listDistritosByProvincia(
    provinciaCodigo: string,
  ): Promise<UbigeoDistrito[]> {
    const rows = await this.db
      .select({
        codigo: ubigeoDistritos.codigo,
        provincia_codigo: ubigeoDistritos.provincia_codigo,
        departamento_codigo: ubigeoDistritos.departamento_codigo,
        nombre: ubigeoDistritos.nombre,
      })
      .from(ubigeoDistritos)
      .where(eq(ubigeoDistritos.provincia_codigo, provinciaCodigo.trim()))
      .orderBy(asc(ubigeoDistritos.nombre), asc(ubigeoDistritos.codigo));

    return rows.map((row) => ({
      codigo: row.codigo.trim(),
      provincia_codigo: row.provincia_codigo.trim(),
      departamento_codigo: row.departamento_codigo.trim(),
      nombre: row.nombre,
    }));
  }

  async findDistritoWithHierarchy(
    codigo: string,
  ): Promise<UbigeoLocation | null> {
    const rows = await this.db
      .select({
        distrito_codigo: ubigeoDistritos.codigo,
        distrito_nombre: ubigeoDistritos.nombre,
        provincia_codigo: ubigeoProvincias.codigo,
        provincia_nombre: ubigeoProvincias.nombre,
        departamento_codigo: ubigeoDepartamentos.codigo,
        departamento_nombre: ubigeoDepartamentos.nombre,
      })
      .from(ubigeoDistritos)
      .innerJoin(
        ubigeoProvincias,
        eq(ubigeoDistritos.provincia_codigo, ubigeoProvincias.codigo),
      )
      .innerJoin(
        ubigeoDepartamentos,
        eq(ubigeoDistritos.departamento_codigo, ubigeoDepartamentos.codigo),
      )
      .where(eq(ubigeoDistritos.codigo, codigo.trim()))
      .limit(1);

    const row = rows[0];
    if (!row) {
      return null;
    }

    const depCodigo = row.departamento_codigo.trim();
    const provCodigo = row.provincia_codigo.trim();
    const distCodigo = row.distrito_codigo.trim();

    return {
      departamento: {
        codigo: depCodigo,
        nombre: row.departamento_nombre,
      },
      provincia: {
        codigo: provCodigo,
        departamento_codigo: depCodigo,
        nombre: row.provincia_nombre,
      },
      distrito: {
        codigo: distCodigo,
        provincia_codigo: provCodigo,
        departamento_codigo: depCodigo,
        nombre: row.distrito_nombre,
      },
    };
  }

  async loadDomainCatalog(): Promise<UbigeoCatalog> {
    const [departamentos, provincias, distritos] = await Promise.all([
      this.db.select().from(ubigeoDepartamentos),
      this.db.select().from(ubigeoProvincias),
      this.db.select().from(ubigeoDistritos),
    ]);

    return createUbigeoCatalog({
      departamentos: departamentos.map((d) => ({
        codigo: d.codigo.trim(),
        nombre: d.nombre,
      })),
      provincias: provincias.map((p) => ({
        codigo: p.codigo.trim(),
        departamento_codigo: p.departamento_codigo.trim(),
        nombre: p.nombre,
      })),
      distritos: distritos.map((d) => ({
        codigo: d.codigo.trim(),
        provincia_codigo: d.provincia_codigo.trim(),
        departamento_codigo: d.departamento_codigo.trim(),
        nombre: d.nombre,
      })),
    });
  }
}
