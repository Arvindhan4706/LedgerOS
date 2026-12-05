import { z } from "zod";
import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api";
import { analyzeSummaryText } from "@/lib/summary-analyzer";

const analyzeSchema = z.object({
  businessId: z.string().uuid(),
  summaryText: z.string().min(3).max(15000),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = analyzeSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const existingClients = await db
      .select({
        id: schema.clients.id,
        name: schema.clients.name,
        companyName: schema.clients.companyName,
        email: schema.clients.email,
        phone: schema.clients.phone,
        currency: schema.clients.currency,
      })
      .from(schema.clients)
      .where(eq(schema.clients.businessId, business.id));

    const result = await analyzeSummaryText({
      summaryText: input.summaryText,
      existingClients,
      defaultCurrency: business.defaultCurrency || "USD",
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
