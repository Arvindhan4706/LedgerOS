import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { parseMilestoneChecklist } from "@/lib/task-importer";

const bulkImportSchema = z.object({
  businessId: z.string().uuid(),
  clientId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  markdown: z.string().min(1).max(100_000),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = bulkImportSchema.parse(body);
    if (!input.clientId && !input.projectId) {
      return jsonError("Either clientId or projectId is required", 400);
    }

    const db = await ensureDbReady();
    const { user, business } = await requireBusinessAccess(input.businessId, { db });

    const { milestones, tasks } = parseMilestoneChecklist(input.markdown);
    if (tasks.length === 0) {
      return jsonError("No checklist tasks (- [ ] ...) found in input", 400);
    }

    let resolvedClientId = input.clientId;

    // If projectId is provided, update project milestones and resolve clientId if needed
    if (input.projectId) {
      const [project] = await db
        .select()
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.id, input.projectId),
            eq(schema.projects.businessId, business.id)
          )
        )
        .limit(1);
      if (!project) return jsonError("Project not found", 404);
      if (!resolvedClientId && project.clientId) {
        resolvedClientId = project.clientId;
      }

      if (milestones.length > 0) {
        await db.insert(schema.projectMilestones).values(
          milestones.map((m) => ({
            projectId: project.id,
            title: m.name.slice(0, 200),
            status: "pending",
          }))
        );
      }
    }

    let createdTasksCount = 0;
    if (resolvedClientId) {
      const [client] = await db
        .select()
        .from(schema.clients)
        .where(
          and(
            eq(schema.clients.id, resolvedClientId),
            eq(schema.clients.businessId, business.id)
          )
        )
        .limit(1);
      if (!client) return jsonError("Client not found", 404);

      const rows = tasks.map((t) => ({
        businessId: business.id,
        clientId: client.id,
        title: t.title.slice(0, 200),
        description: `Milestone: ${t.milestone}`,
        status: t.status,
        priority: t.priority,
        sortOrder: t.sortOrder,
        createdByUserId: user.id,
      }));

      await db.insert(schema.clientTasks).values(rows);
      createdTasksCount = rows.length;
    }

    return jsonOk({
      importedMilestones: milestones.length,
      importedTasks: createdTasksCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
