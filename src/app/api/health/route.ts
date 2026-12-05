import { sql } from "drizzle-orm";
import { ensureDbReady } from "@/db";
import { jsonOk } from "@/lib/api";
import { getIntegrationStatuses } from "@/lib/integrations";

export async function GET() {
  const db = await ensureDbReady();
  await db.execute(sql`SELECT 1`);
  return jsonOk({
    status: "ok",
    timestamp: new Date().toISOString(),
    integrations: getIntegrationStatuses(),
  });
}
