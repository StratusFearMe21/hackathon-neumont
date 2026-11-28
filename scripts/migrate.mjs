// Applies every db/migrations/*.sql file in order. Each file must be safe to
// re-run, since nothing records which files have already been applied.
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Set DATABASE_URL_UNPOOLED or DATABASE_URL.");
}

const databaseUrl = new URL(connectionString);
databaseUrl.searchParams.set("sslmode", "verify-full");
const client = new pg.Client({ connectionString: databaseUrl.toString() });
const directory = new URL("../db/migrations/", import.meta.url);
const files = (await readdir(directory)).filter((file) => file.endsWith(".sql")).sort();

await client.connect();
try {
  for (const file of files) {
    await client.query(await readFile(new URL(file, directory), "utf8"));
    console.log(`Applied ${file}`);
  }
} finally {
  await client.end();
}
