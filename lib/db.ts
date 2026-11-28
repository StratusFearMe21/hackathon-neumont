import "server-only";
import { Pool } from "pg";

let pool: Pool | undefined;

export function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("Set DATABASE_URL to the pooled Neon Postgres URL.");
    }

    const databaseUrl = new URL(connectionString);
    databaseUrl.searchParams.set("sslmode", "verify-full");
    pool = new Pool({
      connectionString: databaseUrl.toString(),
      enableChannelBinding: true,
      connectionTimeoutMillis: 5_000,
      query_timeout: 5_000,
    });
    pool.on("error", (error) => console.error("Idle Postgres connection error", error));
  }
  return pool;
}

export async function readPostgresTime() {
  const { rows } = await getPool().query<{ database_time: Date }>(
    "SELECT CURRENT_TIMESTAMP AS database_time",
  );
  return rows[0].database_time.toISOString();
}
