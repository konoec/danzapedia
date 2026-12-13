import { Pool } from "pg";
import {
  applySqlMigrations,
  createPgPoolSqlExecutor,
  DEFAULT_MIGRATIONS_DIR,
} from "./migrator";

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required.");
  }

  const pool = new Pool({ connectionString });
  try {
    const result = await applySqlMigrations(
      createPgPoolSqlExecutor(pool),
      DEFAULT_MIGRATIONS_DIR,
    );
    console.log(
      `Migrations complete. Applied: ${result.applied.length}, Skipped: ${result.skipped.length}`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
