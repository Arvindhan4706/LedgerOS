import { asc, inArray, type SQL } from "drizzle-orm";
import { schema, type AppDatabase } from "@/db";

export const TASK_STATUSES = ["todo", "in_progress", "review", "done"] as const;
export const TASK_PRIORITIES = ["low", "medium", "high"] as const;

export const STATUS_LABEL: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "In Review",
  done: "Done",
};

/**
 * Loads client tasks (optionally scoped by a drizzle `where` condition)
 * with their comment threads attached, ordered oldest first.
 */
export async function tasksWithComments(
  db: AppDatabase,
  where: SQL<unknown> | undefined
) {
  const rows = await db
    .select()
    .from(schema.clientTasks)
    .where(where)
    .orderBy(asc(schema.clientTasks.sortOrder), asc(schema.clientTasks.createdAt));

  const ids = rows.map((t) => t.id);
  const comments = ids.length
    ? await db
        .select()
        .from(schema.clientTaskComments)
        .where(inArray(schema.clientTaskComments.taskId, ids))
        .orderBy(asc(schema.clientTaskComments.createdAt))
    : [];

  const byTask = new Map<string, typeof comments>();
  for (const c of comments) {
    const arr = byTask.get(c.taskId) || [];
    arr.push(c);
    byTask.set(c.taskId, arr);
  }

  return rows.map((t) => ({ ...t, comments: byTask.get(t.id) || [] }));
}
