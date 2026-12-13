import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import type { Pool, PoolClient } from "pg";

export const MIGRATION_FILENAME_REGEX = /^\d{14}_[a-z0-9_]+\.sql$/;
export const DEFAULT_MIGRATIONS_DIR = resolve(process.cwd(), "migrations");
const MIGRATIONS_TABLE = "_danzapedia_migrations";

export interface SqlMigrationFile {
  filename: string;
  filePath: string;
  sql: string;
  checksum: string;
}

export interface ApplyMigrationsResult {
  applied: string[];
  skipped: string[];
}

export interface SqlMigrationSession {
  query<TRow extends Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<TRow[]>;
  exec(sql: string): Promise<void>;
}

export interface SqlMigrationExecutor extends SqlMigrationSession {
  withTransaction<T>(fn: (tx: SqlMigrationSession) => Promise<T>): Promise<T>;
}

export class InvalidMigrationFilenameError extends Error {
  constructor(public readonly filename: string) {
    super(
      `Invalid migration filename "${filename}". Expected AWS Amplify Gen 3 format: YYYYMMDDHHMMSS_description.sql`,
    );
    this.name = "InvalidMigrationFilenameError";
  }
}

export class MigrationChecksumMismatchError extends Error {
  constructor(
    public readonly filename: string,
    public readonly expectedChecksum: string,
    public readonly actualChecksum: string,
  ) {
    super(
      `Migration checksum mismatch for "${filename}". Applied migrations must remain immutable.`,
    );
    this.name = "MigrationChecksumMismatchError";
  }
}

function computeChecksum(sql: string): string {
  const normalized = sql.replace(/\r\n/g, "\n");
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

export async function listSqlMigrationFiles(
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<SqlMigrationFile[]> {
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const sqlFilenames = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  for (const filename of sqlFilenames) {
    if (!MIGRATION_FILENAME_REGEX.test(filename)) {
      throw new InvalidMigrationFilenameError(filename);
    }
  }

  const files: SqlMigrationFile[] = [];
  for (const filename of sqlFilenames) {
    const filePath = join(migrationsDir, filename);
    const sql = await readFile(filePath, "utf8");
    files.push({
      filename,
      filePath,
      sql,
      checksum: computeChecksum(sql),
    });
  }

  return files;
}

export function createPgliteSqlExecutor(client: PGlite): SqlMigrationExecutor {
  const session: SqlMigrationSession = {
    async query<TRow extends Record<string, unknown>>(
      sql: string,
      params?: readonly unknown[],
    ): Promise<TRow[]> {
      const result = await client.query<TRow>(
        sql,
        params ? [...params] : undefined,
      );
      return result.rows;
    },
    async exec(sql: string): Promise<void> {
      await client.exec(sql);
    },
  };

  return {
    ...session,
    async withTransaction<T>(
      fn: (tx: SqlMigrationSession) => Promise<T>,
    ): Promise<T> {
      await session.exec("BEGIN");
      try {
        const result = await fn(session);
        await session.exec("COMMIT");
        return result;
      } catch (error) {
        await session.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function createPgClientSession(client: PoolClient): SqlMigrationSession {
  return {
    async query<TRow extends Record<string, unknown>>(
      sql: string,
      params?: readonly unknown[],
    ): Promise<TRow[]> {
      const result = await client.query<TRow>(
        sql,
        params ? [...params] : undefined,
      );
      return result.rows;
    },
    async exec(sql: string): Promise<void> {
      await client.query(sql);
    },
  };
}

export function createPgPoolSqlExecutor(pool: Pool): SqlMigrationExecutor {
  return {
    async query<TRow extends Record<string, unknown>>(
      sql: string,
      params?: readonly unknown[],
    ): Promise<TRow[]> {
      const result = await pool.query<TRow>(
        sql,
        params ? [...params] : undefined,
      );
      return result.rows;
    },
    async exec(sql: string): Promise<void> {
      await pool.query(sql);
    },
    async withTransaction<T>(
      fn: (tx: SqlMigrationSession) => Promise<T>,
    ): Promise<T> {
      const client = await pool.connect();
      const session = createPgClientSession(client);
      try {
        await session.exec("BEGIN");
        const result = await fn(session);
        await session.exec("COMMIT");
        return result;
      } catch (error) {
        await session.exec("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

export async function applySqlMigrations(
  executor: SqlMigrationExecutor,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<ApplyMigrationsResult> {
  await executor.exec(`
    CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
      filename text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  const appliedRows = await executor.query<{
    filename: string;
    checksum: string;
  }>(`SELECT filename, checksum FROM ${MIGRATIONS_TABLE} ORDER BY filename ASC`);

  const appliedByFilename = new Map(
    appliedRows.map((row) => [row.filename, row.checksum]),
  );

  const files = await listSqlMigrationFiles(migrationsDir);
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    const existingChecksum = appliedByFilename.get(file.filename);
    if (existingChecksum !== undefined) {
      if (existingChecksum !== file.checksum) {
        throw new MigrationChecksumMismatchError(
          file.filename,
          existingChecksum,
          file.checksum,
        );
      }
      skipped.push(file.filename);
      continue;
    }

    await executor.withTransaction(async (tx) => {
      await tx.exec(file.sql);
      await tx.query(
        `INSERT INTO ${MIGRATIONS_TABLE} (filename, checksum) VALUES ($1, $2)`,
        [file.filename, file.checksum],
      );
    });
    applied.push(file.filename);
  }

  return { applied, skipped };
}
