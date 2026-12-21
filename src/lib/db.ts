import { Pool, types, type QueryResultRow } from "pg";

// Kembalikan kolom DATE apa adanya (YYYY-MM-DD) agar tidak bergeser zona waktu,
// dan NUMERIC sebagai number (harga Rupiah).
types.setTypeParser(1082, (v: string) => v);
types.setTypeParser(1700, (v: string) => parseFloat(v));

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL belum diisi di environment variable.");
    this.name = "DatabaseNotConfiguredError";
  }
}

const globalForPg = globalThis as unknown as { codstudPgPool?: Pool };

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function needsSsl(url: string): boolean {
  if (/sslmode=disable/i.test(url)) return false;
  return /supabase\.(co|com)|pooler\.supabase|sslmode=require/i.test(url);
}

export function getPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new DatabaseNotConfiguredError();

  if (!globalForPg.codstudPgPool) {
    globalForPg.codstudPgPool = new Pool({
      connectionString: url,
      max: process.env.VERCEL ? 2 : 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      ssl: needsSsl(url) ? { rejectUnauthorized: false } : undefined,
    });
  }
  return globalForPg.codstudPgPool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await getPool().query<T>(text, params);
  return result.rows;
}

export async function dbQueryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await dbQuery<T>(text, params);
  return rows[0] ?? null;
}
