import { z } from "zod";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { handleApiError, jsonOk } from "@/lib/api";

const createClientSchema = z.object({
  businessId: z.string().uuid(),
  name: z.string().min(1).max(200),
  companyName: z.string().max(200).optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(40).optional(),
  address: z.string().optional(),
  taxId: z.string().max(100).optional(),
  currency: z.string().max(10).optional(),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    const q = url.searchParams.get("q")?.trim();
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(10, Number(url.searchParams.get("limit") || 50)));
    if (!businessId) return jsonOk({ clients: [] });

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const conditions = [eq(schema.clients.businessId, businessId)];
    if (q) {
      conditions.push(
        or(
          ilike(schema.clients.name, `%${q}%`),
          ilike(schema.clients.companyName, `%${q}%`),
          ilike(schema.clients.email, `%${q}%`)
        )!
      );
    }

    const rows = await db
      .select()
      .from(schema.clients)
      .where(and(...conditions))
      .orderBy(desc(schema.clients.createdAt))
      .limit(limit)
      .offset((page - 1) * limit);

    return jsonOk({ clients: rows, page, limit, hasMore: rows.length === limit });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createClientSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const portalToken = generateToken(24);
    const [client] = await db
      .insert(schema.clients)
      .values({
        businessId: business.id,
        name: input.name.trim(),
        companyName: input.companyName?.trim() || null,
        email: input.email?.trim() || null,
        phone: input.phone?.trim() || null,
        address: input.address?.trim() || null,
        taxId: input.taxId?.trim() || null,
        currency: input.currency?.toUpperCase() || business.defaultCurrency || null,
        notes: input.notes || null,
        portalTokenHash: hashToken(portalToken),
      })
      .returning();

    return jsonOk({ client, portalToken }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
