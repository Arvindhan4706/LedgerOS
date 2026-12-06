// Diagnostic: what migration state does the real DATABASE_URL database have?
import fs from "node:fs";
import path from "node:path";

const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m?.[1] && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

async function main() {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15000 });
  try {
    const tables = await pool.query(
      `SELECT schemaname, tablename FROM pg_tables
       WHERE schemaname NOT IN ('pg_catalog','information_schema')
         AND (tablename LIKE '%migration%' OR schemaname = 'drizzle' OR tablename LIKE 'project%' OR tablename LIKE 'client_task%' OR tablename LIKE 'calendar%')
       ORDER BY schemaname, tablename`
    );
    console.log("Relevant tables:", JSON.stringify(tables.rows));

    for (const t of tables.rows) {
      if (t.tablename.includes("migration")) {
        const r = await pool.query(
          `SELECT * FROM "${t.schemaname}"."${t.tablename}" ORDER BY created_at DESC LIMIT 10`
        );
        console.log(`Rows in ${t.schemaname}.${t.tablename}:`, JSON.stringify(r.rows.map((x: any) => x.tag || x.hash || x.id)));
      }
    }

    const cols = await pool.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name='project_links'`
    );
    console.log("project_links columns:", cols.rows.length);
  } finally {
    await pool.end();
  }
}
main().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
