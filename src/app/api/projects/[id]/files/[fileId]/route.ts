import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireProjectParticipant } from "@/lib/auth";
import { readPrivateFile } from "@/lib/storage";
import { handleApiError, jsonError } from "@/lib/api";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string; fileId: string }> }
) {
  try {
    const { id, fileId } = await context.params;
    const { project, role } = await requireProjectParticipant(id);
    const db = await ensureDbReady();

    const [fileRow] = await db
      .select()
      .from(schema.projectFiles)
      .where(
        and(eq(schema.projectFiles.id, fileId), eq(schema.projectFiles.projectId, project.id))
      )
      .limit(1);

    if (!fileRow) return jsonError("File not found", 404);
    if (role === "client" && !fileRow.clientVisible) {
      return jsonError("Forbidden", 403);
    }

    const buf = await readPrivateFile(fileRow.storageKey);
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": fileRow.mimeType,
        "Content-Disposition": `attachment; filename="${fileRow.fileName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
