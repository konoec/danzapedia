import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import type {
  UbigeoDepartamento,
  UbigeoDistrito,
  UbigeoProvincia,
} from "@/domain";
import type { AppDb } from "./client";
import {
  ubigeoDepartamentos,
  ubigeoDistritos,
  ubigeoProvincias,
} from "./schema";

export const DEFAULT_UBIGEO_DATA_PATH = resolve(
  process.cwd(),
  "data",
  "ubigeo-inei.json",
);

export interface UbigeoDatasetMetadata {
  source: string;
  dataset_url: string;
  resource_url: string;
  dataset_modified: string;
  counts: {
    departamentos: number;
    provincias: number;
    distritos: number;
  };
}

export interface UbigeoDataset {
  metadata: UbigeoDatasetMetadata;
  departamentos: UbigeoDepartamento[];
  provincias: UbigeoProvincia[];
  distritos: UbigeoDistrito[];
}

export interface SeedUbigeoResult {
  departamentos: number;
  provincias: number;
  distritos: number;
}

const CHUNK_SIZE = 250;

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export async function loadOfficialUbigeoDataset(
  filePath: string = DEFAULT_UBIGEO_DATA_PATH,
): Promise<UbigeoDataset> {
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as UbigeoDataset;
}

export async function seedUbigeo(
  db: AppDb,
  dataset?: UbigeoDataset,
): Promise<SeedUbigeoResult> {
  const data = dataset ?? (await loadOfficialUbigeoDataset());

  await db.transaction(async (tx) => {
    for (const chunk of chunkArray(data.departamentos, CHUNK_SIZE)) {
      await tx
        .insert(ubigeoDepartamentos)
        .values(chunk)
        .onConflictDoUpdate({
          target: ubigeoDepartamentos.codigo,
          set: { nombre: sql`excluded.nombre` },
        });
    }

    for (const chunk of chunkArray(data.provincias, CHUNK_SIZE)) {
      await tx
        .insert(ubigeoProvincias)
        .values(chunk)
        .onConflictDoUpdate({
          target: ubigeoProvincias.codigo,
          set: {
            departamento_codigo: sql`excluded.departamento_codigo`,
            nombre: sql`excluded.nombre`,
          },
        });
    }

    for (const chunk of chunkArray(data.distritos, CHUNK_SIZE)) {
      await tx
        .insert(ubigeoDistritos)
        .values(chunk)
        .onConflictDoUpdate({
          target: ubigeoDistritos.codigo,
          set: {
            provincia_codigo: sql`excluded.provincia_codigo`,
            departamento_codigo: sql`excluded.departamento_codigo`,
            nombre: sql`excluded.nombre`,
          },
        });
    }
  });

  return {
    departamentos: data.departamentos.length,
    provincias: data.provincias.length,
    distritos: data.distritos.length,
  };
}
