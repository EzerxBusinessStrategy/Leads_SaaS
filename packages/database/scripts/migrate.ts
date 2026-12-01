import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const connectionString = process.env.MIGRATION_DATABASE_URL;

if (!connectionString) {
  throw new Error("MIGRATION_DATABASE_URL is required to run database migrations.");
}

const databaseHost = new URL(connectionString).hostname;
const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

if (!localHosts.has(databaseHost) && process.env.ALLOW_REMOTE_DB_MIGRATIONS !== "true") {
  throw new Error("Remote migrations require ALLOW_REMOTE_DB_MIGRATIONS=true after manual review.");
}

const pool = new pg.Pool({ connectionString });

try {
  await pool.query("CREATE SCHEMA IF NOT EXISTS platform");
  await pool.query(
    "CREATE TABLE IF NOT EXISTS platform.schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );

  const files = (await readdir(new URL("../migrations/", import.meta.url)))
    .filter((file) => /^\d+.*\.sql$/.test(file))
    .sort();

  for (const name of files) {
    const { rowCount } = await pool.query(
      "SELECT name FROM platform.schema_migrations WHERE name = $1",
      [name],
    );

    if (rowCount) continue;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(await readFile(new URL("../migrations/" + name, import.meta.url), "utf8"));
      await client.query("INSERT INTO platform.schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.info("Applied " + name);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
} finally {
  await pool.end();
}
