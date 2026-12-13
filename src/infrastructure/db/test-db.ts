import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { AppDb } from "./client";
import {
  applySqlMigrations,
  createPgliteSqlExecutor,
  DEFAULT_MIGRATIONS_DIR,
} from "./migrator";
import { dbSchema } from "./schema";

export interface TestDbHandle {
  db: AppDb;
  client: PGlite;
  close: () => Promise<void>;
}

export async function createTestDb(
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<TestDbHandle> {
  const client = new PGlite();
  await applySqlMigrations(createPgliteSqlExecutor(client), migrationsDir);
  const db = drizzlePglite(client, { schema: dbSchema });

  return {
    db,
    client,
    close: async () => {
      await client.close();
    },
  };
}
