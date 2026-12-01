import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

if (process.env.NODE_ENV === "production") {
  throw new Error("Development seeds cannot run when NODE_ENV=production.");
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to run development seeds.");
}

const databaseHost = new URL(connectionString).hostname;
const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

if (!localHosts.has(databaseHost) && process.env.ALLOW_REMOTE_DB_SEEDS !== "true") {
  throw new Error("Remote development seeds require ALLOW_REMOTE_DB_SEEDS=true after review.");
}

const pool = new pg.Pool({ connectionString });

try {
  const files = (await readdir(new URL("../seeds/dev/", import.meta.url)))
    .filter((file) => /^\d+.*\.sql$/.test(file))
    .sort();

  for (const name of files) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(await readFile(new URL("../seeds/dev/" + name, import.meta.url), "utf8"));
      await client.query("COMMIT");
      console.info("Applied development seed " + name);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  if (files.length === 0) console.info("No development seed SQL files are defined.");
} finally {
  await pool.end();
}
