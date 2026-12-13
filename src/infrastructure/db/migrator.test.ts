import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, describe, expect, it } from "vitest";
import {
  applySqlMigrations,
  createPgliteSqlExecutor,
  InvalidMigrationFilenameError,
  listSqlMigrationFiles,
  MigrationChecksumMismatchError,
} from "./migrator";

const tempDirs: string[] = [];

async function createTempMigrationsDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "danzapedia-migrations-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

describe("SQL migration runner (Amplify Gen 3 format)", () => {
  it("lists migrations sorted by UTC timestamp and rejects invalid .sql filenames", async () => {
    const dir = await createTempMigrationsDir();
    await writeFile(
      join(dir, "20261213160500_add_index.sql"),
      "CREATE INDEX idx_sample ON sample(name);",
      "utf8",
    );
    await writeFile(
      join(dir, "20261213160000_create_sample.sql"),
      "CREATE TABLE sample (id int PRIMARY KEY, name text NOT NULL);",
      "utf8",
    );
    await writeFile(join(dir, "README.md"), "# ignored", "utf8");

    const files = await listSqlMigrationFiles(dir);
    expect(files.map((file) => file.filename)).toEqual([
      "20261213160000_create_sample.sql",
      "20261213160500_add_index.sql",
    ]);
    expect(files[0]?.checksum).toMatch(/^[a-f0-9]{64}$/);

    await writeFile(join(dir, "0001_bad_name.sql"), "SELECT 1;", "utf8");
    await expect(listSqlMigrationFiles(dir)).rejects.toThrow(
      InvalidMigrationFilenameError,
    );
  });

  it("applies migrations in order on PGlite and skips already-applied files idempotently", async () => {
    const dir = await createTempMigrationsDir();
    await writeFile(
      join(dir, "20261213160000_create_items.sql"),
      `
        CREATE TABLE items (
          id serial PRIMARY KEY,
          label text NOT NULL
        );
      `,
      "utf8",
    );
    await writeFile(
      join(dir, "20261213160100_seed_item.sql"),
      `
        INSERT INTO items (label) VALUES ('marinera');
      `,
      "utf8",
    );

    const client = new PGlite();
    try {
      const executor = createPgliteSqlExecutor(client);

      const firstRun = await applySqlMigrations(executor, dir);
      expect(firstRun).toEqual({
        applied: [
          "20261213160000_create_items.sql",
          "20261213160100_seed_item.sql",
        ],
        skipped: [],
      });

      const secondRun = await applySqlMigrations(executor, dir);
      expect(secondRun).toEqual({
        applied: [],
        skipped: [
          "20261213160000_create_items.sql",
          "20261213160100_seed_item.sql",
        ],
      });

      const rows = await client.query<{ label: string }>(
        "SELECT label FROM items",
      );
      expect(rows.rows).toEqual([{ label: "marinera" }]);
    } finally {
      await client.close();
    }
  });

  it("throws MigrationChecksumMismatchError when an already-applied migration is altered", async () => {
    const dir = await createTempMigrationsDir();
    const filePath = join(dir, "20261213160000_create_demo.sql");
    await writeFile(filePath, "CREATE TABLE demo (id int PRIMARY KEY);", "utf8");

    const client = new PGlite();
    try {
      const executor = createPgliteSqlExecutor(client);
      await applySqlMigrations(executor, dir);

      await writeFile(
        filePath,
        "CREATE TABLE demo (id int PRIMARY KEY, extra text);",
        "utf8",
      );

      await expect(applySqlMigrations(executor, dir)).rejects.toThrow(
        MigrationChecksumMismatchError,
      );
    } finally {
      await client.close();
    }
  });

  it("rolls back a failing migration so partial DDL is not persisted", async () => {
    const dir = await createTempMigrationsDir();
    await writeFile(
      join(dir, "20261213160000_broken_migration.sql"),
      `
        CREATE TABLE partial_table (id int PRIMARY KEY);
        INSERT INTO nonexistent_table VALUES (1);
      `,
      "utf8",
    );

    const client = new PGlite();
    try {
      const executor = createPgliteSqlExecutor(client);
      await expect(applySqlMigrations(executor, dir)).rejects.toThrow();

      const tableCheck = await client.query<{ exists: boolean }>(
        `SELECT EXISTS (
          SELECT 1 FROM information_schema.tables WHERE table_name = 'partial_table'
        ) AS exists`,
      );
      expect(tableCheck.rows[0]?.exists).toBe(false);
    } finally {
      await client.close();
    }
  });
});
