import { z } from "zod";
import { and, asc, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireProjectParticipant } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { project, role } = await requireProjectParticipant(id);
    const db = await ensureDbReady();

    const [clientRow, milestones, allTasks, updates, allFiles, allLinks] = await Promise.all([
      db.select().from(schema.clients).where(eq(schema.clients.id, project.clientId)).limit(1),
      db
        .select()
        .from(schema.projectMilestones)
        .where(eq(schema.projectMilestones.projectId, project.id))
        .orderBy(asc(schema.projectMilestones.sortOrder), asc(schema.projectMilestones.createdAt)),
      db
        .select()
        .from(schema.projectTasks)
        .where(eq(schema.projectTasks.projectId, project.id))
        .orderBy(asc(schema.projectTasks.createdAt)),
      db
        .select()
        .from(schema.projectUpdates)
        .where(eq(schema.projectUpdates.projectId, project.id))
        .orderBy(desc(schema.projectUpdates.createdAt)),
      db
        .select()
        .from(schema.projectFiles)
        .where(eq(schema.projectFiles.projectId, project.id))
        .orderBy(desc(schema.projectFiles.createdAt)),
      db
        .select({
          id: schema.projectLinks.id,
          projectId: schema.projectLinks.projectId,
          addedByUserId: schema.projectLinks.addedByUserId,
          title: schema.projectLinks.title,
          url: schema.projectLinks.url,
          clientVisible: schema.projectLinks.clientVisible,
          createdAt: schema.projectLinks.createdAt,
        })
        .from(schema.projectLinks)
        .where(eq(schema.projectLinks.projectId, project.id))
        .orderBy(desc(schema.projectLinks.createdAt)),
    ]);

    const tasks = role === "client" ? allTasks.filter((t) => t.clientVisible) : allTasks;
    const files = role === "client" ? allFiles.filter((f) => f.clientVisible) : allFiles;
    const links =
      role === "client"
        ? allLinks
            .filter((l) => l.clientVisible)
            .map((l) => ({
              ...l,
              url: null,
            }))
        : allLinks;

    return jsonOk({
      project,
      client: clientRow[0] ?? null,
      milestones,
      tasks,
      updates,
      files,
      links,
      role,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_project"),
    name: z.string().min(1).max(200).optional(),
    status: z.enum(["active", "in_review", "completed", "archived"]).optional(),
    progressPercent: z.number().int().min(0).max(100).optional(),
  }),
  z.object({
    action: z.literal("create_milestone"),
    title: z.string().min(1).max(200),
    description: z.string().optional(),
    dueDate: z.string().nullable().optional(),
    amount: z.union([z.number(), z.string()]).nullable().optional(),
  }),
  z.object({
    action: z.literal("request_milestone_approval"),
    milestoneId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("client_milestone_decision"),
    milestoneId: z.string().uuid(),
    decision: z.enum(["approved", "changes_requested"]),
    note: z.string().optional(),
  }),
  z.object({
    action: z.literal("create_task"),
    title: z.string().min(1).max(255),
    milestoneId: z.string().uuid().nullable().optional(),
    clientVisible: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("update_task_status"),
    taskId: z.string().uuid(),
    status: z.enum(["todo", "in_progress", "done"]),
  }),
  z.object({
    action: z.literal("update_task"),
    taskId: z.string().uuid(),
    title: z.string().min(1).max(255),
  }),
  z.object({
    action: z.literal("delete_task"),
    taskId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("post_update"),
    title: z.string().min(1).max(200),
    body: z.string().min(1),
    updateType: z.enum(["progress", "revision_request"]).default("progress"),
  }),
  z.object({
    action: z.literal("add_link"),
    title: z.string().min(1).max(200),
    url: z.string().url(),
    clientVisible: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("remove_link"),
    linkId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("convert_milestone_to_invoice"),
    milestoneId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("set_link_visibility"),
    linkId: z.string().uuid(),
    clientVisible: z.boolean(),
  }),
  z.object({
    action: z.literal("confirm_completion"),
    rating: z.number().int().min(1).max(5).optional(),
    feedback: z.string().optional(),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user, project, business, role } = await requireProjectParticipant(id);
    const body = await req.json();
    const input = actionSchema.parse(body);
    const db = await ensureDbReady();

    // Enforce owner-only actions
    if (
      [
        "update_project",
        "create_milestone",
        "request_milestone_approval",
        "create_task",
        "update_task_status",
        "update_task",
        "delete_task",
        "set_link_visibility",
        "add_link",
        "remove_link",
      ].includes(input.action) &&
      role !== "owner"
    ) {
      return jsonError("Forbidden: Only the freelancer owner can perform this action", 403);
    }

    if (input.action === "update_project") {
      const [updated] = await db
        .update(schema.projects)
        .set({
          ...(input.name ? { name: input.name.trim() } : {}),
          ...(input.status ? { status: input.status } : {}),
          ...(input.progressPercent !== undefined ? { progressPercent: input.progressPercent } : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.projects.id, project.id))
        .returning();
      return jsonOk({ project: updated });
    }

    if (input.action === "create_milestone") {
      const [ms] = await db
        .insert(schema.projectMilestones)
        .values({
          projectId: project.id,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          amount: input.amount ? String(input.amount) : null,
          status: "pending",
        })
        .returning();
      return jsonOk({ milestone: ms }, 201);
    }

    if (input.action === "request_milestone_approval") {
      const [ms] = await db
        .update(schema.projectMilestones)
        .set({ status: "awaiting_approval" })
        .where(
          and(
            eq(schema.projectMilestones.id, input.milestoneId),
            eq(schema.projectMilestones.projectId, project.id)
          )
        )
        .returning();

      // Notify linked client user
      const [clientUser] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.clientId, project.clientId))
        .limit(1);
      if (clientUser && ms) {
        await db.insert(schema.notifications).values({
          userId: clientUser.id,
          businessId: business.id,
          type: "milestone_approval_requested",
          title: `Milestone ready for review: ${ms.title}`,
          message: `Please review and approve milestone "${ms.title}" on project ${project.name}.`,
          linkUrl: `/client/projects/${project.id}`,
        });
      }
      return jsonOk({ milestone: ms });
    }

    if (input.action === "client_milestone_decision") {
      if (role !== "client") {
        return jsonError("Only the assigned client can approve or request changes", 403);
      }
      const now = new Date();
      const [ms] = await db
        .update(schema.projectMilestones)
        .set({
          status: input.decision,
          approvalNote: input.note || null,
          approvedAt: input.decision === "approved" ? now : null,
        })
        .where(
          and(
            eq(schema.projectMilestones.id, input.milestoneId),
            eq(schema.projectMilestones.projectId, project.id)
          )
        )
        .returning();

      await db.insert(schema.projectUpdates).values({
        projectId: project.id,
        authorUserId: user.id,
        title:
          input.decision === "approved"
            ? `Milestone Approved: ${ms?.title || ""}`
            : `Changes Requested: ${ms?.title || ""}`,
        body: input.note || (input.decision === "approved" ? "Client approved milestone." : "Client requested revisions."),
        updateType: input.decision === "approved" ? "milestone_approval" : "revision_request",
      });

      await db.insert(schema.notifications).values({
        userId: business.userId,
        businessId: business.id,
        type: "milestone_decision",
        title: `${input.decision === "approved" ? "Milestone Approved" : "Revision Requested"}`,
        message: `${ms?.title || "Milestone"} on ${project.name}: ${input.note || input.decision}`,
        linkUrl: `/app/projects/${project.id}`,
      });

      return jsonOk({ milestone: ms });
    }

    if (input.action === "create_task") {
      const [task] = await db
        .insert(schema.projectTasks)
        .values({
          projectId: project.id,
          milestoneId: input.milestoneId || null,
          title: input.title.trim(),
          clientVisible: input.clientVisible,
        })
        .returning();
      return jsonOk({ task }, 201);
    }

    if (input.action === "update_task_status") {
      const [task] = await db
        .update(schema.projectTasks)
        .set({ status: input.status })
        .where(
          and(
            eq(schema.projectTasks.id, input.taskId),
            eq(schema.projectTasks.projectId, project.id)
          )
        )
        .returning();
      return jsonOk({ task });
    }

    if (input.action === "update_task") {
      const [task] = await db
        .update(schema.projectTasks)
        .set({ title: input.title.trim() })
        .where(and(eq(schema.projectTasks.id, input.taskId), eq(schema.projectTasks.projectId, project.id)))
        .returning();
      return jsonOk({ task });
    }

    if (input.action === "delete_task") {
      await db
        .delete(schema.projectTasks)
        .where(and(eq(schema.projectTasks.id, input.taskId), eq(schema.projectTasks.projectId, project.id)));
      return jsonOk({ removed: true });
    }

    if (input.action === "post_update") {
      const [update] = await db
        .insert(schema.projectUpdates)
        .values({
          projectId: project.id,
          authorUserId: user.id,
          title: input.title.trim(),
          body: input.body.trim(),
          updateType: role === "client" ? "revision_request" : input.updateType,
        })
        .returning();

      if (role === "client") {
        await db.insert(schema.notifications).values({
          userId: business.userId,
          businessId: business.id,
          type: "client_feedback",
          title: `Feedback on ${project.name}`,
          message: `${input.title}: ${input.body.slice(0, 140)}`,
          linkUrl: `/app/projects/${project.id}`,
        });
      }
      return jsonOk({ update }, 201);
    }

    if (input.action === "add_link") {
      const [link] = await db
        .insert(schema.projectLinks)
        .values({
          projectId: project.id,
          addedByUserId: user.id,
          title: input.title.trim(),
          url: input.url.trim(),
          clientVisible: input.clientVisible,
        })
        .returning();
      return jsonOk({ link }, 201);
    }

    if (input.action === "remove_link") {
      await db
        .delete(schema.projectLinks)
        .where(
          and(
            eq(schema.projectLinks.id, input.linkId),
            eq(schema.projectLinks.projectId, project.id)
          )
        );
      return jsonOk({ removed: true });
    }

    if (input.action === "convert_milestone_to_invoice") {
      if (role !== "owner") return jsonError("Only owner can invoice milestones", 403);
      const [ms] = await db
        .select()
        .from(schema.projectMilestones)
        .where(
          and(
            eq(schema.projectMilestones.id, input.milestoneId),
            eq(schema.projectMilestones.projectId, project.id)
          )
        )
        .limit(1);
      if (!ms) return jsonError("Milestone not found", 404);

      const [biz] = await db
        .select()
        .from(schema.businesses)
        .where(eq(schema.businesses.id, project.businessId))
        .limit(1);
      if (!biz) return jsonError("Business not found", 404);

      const [clientRow] = await db
        .select()
        .from(schema.clients)
        .where(eq(schema.clients.id, project.clientId))
        .limit(1);

      const { computeInvoiceTotals, formatInvoiceNumber } = await import("@/lib/finance");
      const { generateToken, hashToken } = await import("@/lib/crypto");

      const amount = ms.amount || "0";
      const totals = computeInvoiceTotals({
        items: [
          {
            description: `${project.name} — ${ms.title}`,
            quantity: 1,
            unitPrice: amount,
            taxRate: biz.defaultTaxRate || "0",
          },
        ],
        amountPaid: "0",
      });

      const issueDate = new Date();
      const dueDate = new Date(Date.now() + (biz.defaultPaymentTermsDays ?? 14) * 86400000);
      const invoiceNumber = formatInvoiceNumber(
        biz.invoiceNumberFormat,
        biz.invoicePrefix,
        biz.nextInvoiceSequence,
        issueDate
      );
      const rawShareToken = generateToken(24);
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

      const [inv] = await db
        .insert(schema.invoices)
        .values({
          businessId: biz.id,
          clientId: project.clientId,
          projectId: project.id,
          invoiceNumber,
          title: `${project.name}: ${ms.title}`,
          status: "draft",
          issueDate,
          dueDate,
          currency: (clientRow?.currency || biz.defaultCurrency || "USD").toUpperCase(),
          subtotal: totals.subtotal,
          discountTotal: totals.discountTotal,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          amountPaid: "0.0000",
          balanceDue: totals.grandTotal,
          paymentInstructions: biz.defaultPaymentInstructions ?? null,
          paymentLinkUrl: `${appUrl}/portal/invoice/${rawShareToken}`,
          notes: ms.description || null,
          shareTokenHash: hashToken(rawShareToken),
        })
        .returning();

      if (inv) {
        await db.insert(schema.invoiceItems).values({
          invoiceId: inv.id,
          description: `${project.name} — ${ms.title}`,
          quantity: "1",
          unitPrice: String(amount),
          taxRate: String(biz.defaultTaxRate || "0"),
          lineSubtotal: totals.items[0]!.lineSubtotal,
          lineTax: totals.items[0]!.lineTax,
          lineTotal: totals.items[0]!.lineTotal,
          sortOrder: 0,
        });
        await db
          .update(schema.businesses)
          .set({ nextInvoiceSequence: biz.nextInvoiceSequence + 1, updatedAt: new Date() })
          .where(eq(schema.businesses.id, biz.id));
      }

      return jsonOk({ invoice: inv }, 201);
    }

    if (input.action === "set_link_visibility") {
      const [link] = await db
        .update(schema.projectLinks)
        .set({ clientVisible: input.clientVisible })
        .where(and(eq(schema.projectLinks.id, input.linkId), eq(schema.projectLinks.projectId, project.id)))
        .returning();
      return jsonOk({ link });
    }


    // confirm_completion
    if (role !== "client") {
      return jsonError("Only the assigned client can confirm project completion", 403);
    }
    const now = new Date();
    const [updated] = await db
      .update(schema.projects)
      .set({
        status: "completed",
        progressPercent: 100,
        completedConfirmedAt: now,
        clientRating: input.rating ?? null,
        clientFeedback: input.feedback ?? null,
        updatedAt: now,
      })
      .where(eq(schema.projects.id, project.id))
      .returning();

    await db.insert(schema.projectUpdates).values({
      projectId: project.id,
      authorUserId: user.id,
      title: "Project Completion Confirmed",
      body: input.feedback || "Client confirmed project completion.",
      updateType: "completion",
    });

    return jsonOk({ project: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchProjectSchema = z.object({
  businessId: z.string().uuid().optional(),
  action: z.string().optional(),
  name: z.string().min(1).max(200).optional(),
  description: z.string().nullable().optional(),
  status: z.enum(["active", "in_review", "completed", "archived"]).optional(),
  progressPercent: z.number().int().min(0).max(100).optional(),
  deadline: z.string().nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { project, role } = await requireProjectParticipant(id);
    if (role !== "owner") {
      return jsonError("Forbidden: only the owner can update project details", 403);
    }
    const body = await req.json();
    const input = patchProjectSchema.parse(body);
    const db = await ensureDbReady();

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (input.name !== undefined) updates.name = input.name.trim();
    if (input.description !== undefined) updates.description = input.description;
    if (input.status !== undefined) updates.status = input.status;
    if (input.progressPercent !== undefined) updates.progressPercent = input.progressPercent;
    if (input.deadline !== undefined) {
      updates.deadline = input.deadline ? new Date(input.deadline) : null;
    }

    const [updated] = await db
      .update(schema.projects)
      .set(updates)
      .where(eq(schema.projects.id, project.id))
      .returning();

    return jsonOk({ project: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { project, role } = await requireProjectParticipant(id);
    if (role !== "owner") {
      return jsonError("Forbidden: only the owner can delete projects", 403);
    }
    const db = await ensureDbReady();
    await db.delete(schema.projects).where(eq(schema.projects.id, project.id));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
