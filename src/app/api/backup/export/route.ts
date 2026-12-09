import { eq, inArray } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonError("businessId is required", 400);

    const { business } = await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const [
      clients,
      projects,
      invoices,
      estimates,
      payments,
      income,
      expenses,
      products,
      recurring,
      templates,
      savedNotes,
      calendarEvents,
      clientTasks,
      messages,
    ] = await Promise.all([
      db.select().from(schema.clients).where(eq(schema.clients.businessId, business.id)),
      db.select().from(schema.projects).where(eq(schema.projects.businessId, business.id)),
      db.select().from(schema.invoices).where(eq(schema.invoices.businessId, business.id)),
      db.select().from(schema.estimates).where(eq(schema.estimates.businessId, business.id)),
      db.select().from(schema.payments).where(eq(schema.payments.businessId, business.id)),
      db.select().from(schema.incomeEntries).where(eq(schema.incomeEntries.businessId, business.id)),
      db.select().from(schema.expenses).where(eq(schema.expenses.businessId, business.id)),
      db.select().from(schema.productsServices).where(eq(schema.productsServices.businessId, business.id)),
      db.select().from(schema.recurringBillingSchedules).where(eq(schema.recurringBillingSchedules.businessId, business.id)),
      db.select().from(schema.invoiceTemplates).where(eq(schema.invoiceTemplates.businessId, business.id)),
      db.select().from(schema.savedNotes).where(eq(schema.savedNotes.businessId, business.id)),
      db.select().from(schema.calendarEvents).where(eq(schema.calendarEvents.businessId, business.id)),
      db.select().from(schema.clientTasks).where(eq(schema.clientTasks.businessId, business.id)),
      db.select().from(schema.messages).where(eq(schema.messages.businessId, business.id)),
    ]);

    const invoiceIds = invoices.map((i) => i.id);
    const estimateIds = estimates.map((e) => e.id);
    const projectIds = projects.map((p) => p.id);
    const taskIds = clientTasks.map((t) => t.id);

    const [
      invoiceItems,
      estimateItems,
      projectMilestones,
      projectTasks,
      projectUpdates,
      projectLinks,
      projectFiles,
      clientTaskComments,
    ] = await Promise.all([
      invoiceIds.length ? db.select().from(schema.invoiceItems).where(inArray(schema.invoiceItems.invoiceId, invoiceIds)) : Promise.resolve([]),
      estimateIds.length ? db.select().from(schema.estimateItems).where(inArray(schema.estimateItems.estimateId, estimateIds)) : Promise.resolve([]),
      projectIds.length ? db.select().from(schema.projectMilestones).where(inArray(schema.projectMilestones.projectId, projectIds)) : Promise.resolve([]),
      projectIds.length ? db.select().from(schema.projectTasks).where(inArray(schema.projectTasks.projectId, projectIds)) : Promise.resolve([]),
      projectIds.length ? db.select().from(schema.projectUpdates).where(inArray(schema.projectUpdates.projectId, projectIds)) : Promise.resolve([]),
      projectIds.length ? db.select().from(schema.projectLinks).where(inArray(schema.projectLinks.projectId, projectIds)) : Promise.resolve([]),
      projectIds.length ? db.select().from(schema.projectFiles).where(inArray(schema.projectFiles.projectId, projectIds)) : Promise.resolve([]),
      taskIds.length ? db.select().from(schema.clientTaskComments).where(inArray(schema.clientTaskComments.taskId, taskIds)) : Promise.resolve([]),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      version: "1.1",
      business,
      clients,
      projects,
      projectMilestones,
      projectTasks,
      projectUpdates,
      projectLinks,
      projectFiles,
      invoices,
      invoiceItems,
      estimates,
      estimateItems,
      payments,
      income,
      expenses,
      products,
      recurring,
      templates,
      savedNotes,
      calendarEvents,
      clientTasks,
      clientTaskComments,
      messages,
    };

    return new Response(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="ledgeros-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
