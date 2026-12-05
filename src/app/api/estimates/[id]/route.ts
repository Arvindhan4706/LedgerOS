import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { canTransitionEstimateStatus, type EstimateStatus } from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonError("businessId is required", 400);

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const [estimate] = await db
      .select()
      .from(schema.estimates)
      .where(and(eq(schema.estimates.id, id), eq(schema.estimates.businessId, businessId)))
      .limit(1);

    if (!estimate) return jsonError("Estimate not found", 404);

    const items = await db
      .select()
      .from(schema.estimateItems)
      .where(eq(schema.estimateItems.estimateId, estimate.id));

    return jsonOk({ estimate, items });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchEstimateSchema = z.object({
  businessId: z.string().uuid(),
  status: z.enum(["draft", "sent", "viewed", "accepted", "rejected", "expired", "converted"]),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = patchEstimateSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [existing] = await db
      .select()
      .from(schema.estimates)
      .where(and(eq(schema.estimates.id, id), eq(schema.estimates.businessId, business.id)))
      .limit(1);

    if (!existing) return jsonError("Estimate not found", 404);

    if (
      !canTransitionEstimateStatus(
        existing.status as EstimateStatus,
        input.status as EstimateStatus
      )
    ) {
      return jsonError(
        `Invalid estimate status transition from '${existing.status}' to '${input.status}'`,
        400
      );
    }

    const [updated] = await db
      .update(schema.estimates)
      .set({ status: input.status, updatedAt: new Date() })
      .where(eq(schema.estimates.id, existing.id))
      .returning();

    return jsonOk({ estimate: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
