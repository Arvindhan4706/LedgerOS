import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { sendEmail } from "@/lib/email";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as { businessId?: string };
    if (!body.businessId) return jsonError("businessId is required", 400);

    const { business } = await requireBusinessAccess(body.businessId);
    const db = await ensureDbReady();

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(and(eq(schema.clients.id, id), eq(schema.clients.businessId, business.id)))
      .limit(1);

    if (!client) return jsonError("Client not found", 404);
    if (!client.email) return jsonError("Client must have an email address to be invited", 400);

    const email = client.email.trim().toLowerCase();
    const rawToken = generateToken(24);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await db.transaction(async (tx) => {
      let [clientUser] = await tx
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, email))
        .limit(1);

      if (!clientUser) {
        const [created] = await tx
          .insert(schema.users)
          .values({
            email,
            fullName: client.name,
            role: "client",
            clientId: client.id,
          })
          .returning();
        clientUser = created!;
      } else if (clientUser.role === "owner") {
        throw new Error("Cannot invite the owner email as a client");
      } else {
        await tx
          .update(schema.users)
          .set({ clientId: client.id, updatedAt: new Date() })
          .where(eq(schema.users.id, clientUser.id));
      }

      await tx.insert(schema.verificationTokens).values({
        userId: clientUser.id,
        tokenType: "client_invite",
        tokenHash,
        expiresAt,
      });

      await tx
        .update(schema.clients)
        .set({ portalEnabled: true, updatedAt: new Date() })
        .where(eq(schema.clients.id, client.id));
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const inviteUrl = `${appUrl}/invite/${rawToken}`;

    const emailResult = await sendEmail(
      {
        businessId: business.id,
        to: email,
        subject: `You're invited to ${business.name}'s Client Portal`,
        html: `<p>Hello ${client.name},</p><p>${business.name} has invited you to view your projects, milestones, files, estimates, and invoices.</p><p><a href="${inviteUrl}">Accept Invitation & Set Password</a></p>`,
      },
      db
    );

    return jsonOk({ inviteUrl, emailDelivery: emailResult });
  } catch (err) {
    return handleApiError(err);
  }
}
