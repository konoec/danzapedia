import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool, type PoolConfig } from "pg";
import { type DanzapediaDbSchema, dbSchema } from "./schema";

export type DrizzlePgDb<
  TSchema extends Record<string, unknown> = Record<string, never>,
> = PgDatabase<PgQueryResultHKT, TSchema>;

export type AppDb = DrizzlePgDb<DanzapediaDbSchema>;

export interface PgDbHandle<TSchema extends Record<string, unknown>> {
  db: DrizzlePgDb<TSchema>;
  pool: Pool;
  close: () => Promise<void>;
}

export function createPgDb<TSchema extends Record<string, unknown>>(
  config: string | PoolConfig,
  schema: TSchema,
): PgDbHandle<TSchema> {
  const pool =
    typeof config === "string"
      ? new Pool({ connectionString: config })
      : new Pool(config);
  const db = drizzleNodePg(pool, { schema });

  return {
    db,
    pool,
    close: async () => {
      await pool.end();
    },
  };
}

export function createDanzapediaPgDb(
  config: string | PoolConfig,
): PgDbHandle<DanzapediaDbSchema> {
  return createPgDb(config, dbSchema);
}
