import { ensureDbReady, schema, type AppDatabase } from "@/db";

export async function createNotification(params: {
  userId: string;
  businessId?: string | null;
  type: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  db?: AppDatabase;
}) {
  const db = params.db ?? (await ensureDbReady());
  await db.insert(schema.notifications).values({
    userId: params.userId,
    businessId: params.businessId ?? null,
    type: params.type,
    title: params.title,
    message: params.message,
    linkUrl: params.linkUrl ?? null,
  });
}
