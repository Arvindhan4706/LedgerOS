import { and, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireProjectParticipant } from "@/lib/auth";
import { savePrivateFile, validateUploadFile } from "@/lib/storage";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user, project, business, role } = await requireProjectParticipant(id);
    const formData = await req.formData();
    const file = formData.get("file");
    const clientVisible =
      role === "client" ? true : formData.get("clientVisible")?.toString() !== "false";

    if (!(file instanceof File)) return jsonError("File is required", 400);
    validateUploadFile({ type: file.type, size: file.size, name: file.name });

    const buffer = Buffer.from(await file.arrayBuffer());
    const { storageKey } = await savePrivateFile(business.id, file.name, buffer);

    const db = await ensureDbReady();
    const existingSameName = await db
      .select()
      .from(schema.projectFiles)
      .where(
        and(
          eq(schema.projectFiles.projectId, project.id),
          eq(schema.projectFiles.fileName, file.name)
        )
      )
      .orderBy(desc(schema.projectFiles.version))
      .limit(1);

    const nextVersion = existingSameName[0] ? existingSameName[0].version + 1 : 1;

    const [created] = await db
      .insert(schema.projectFiles)
      .values({
        projectId: project.id,
        uploadedByUserId: user.id,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        storageKey,
        version: nextVersion,
        clientVisible,
      })
      .returning();

    return jsonOk({ file: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
