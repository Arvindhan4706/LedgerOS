import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { SYSTEM_CONFIG } from "./config";

function getStorageRoot(): string {
  const dir = process.env.STORAGE_LOCAL_DIR?.trim() || "storage/uploads";
  const resolved = path.resolve(process.cwd(), dir);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return resolved;
}

export function validateUploadFile(file: { type: string; size: number; name: string }) {
  if (file.size <= 0 || file.size > SYSTEM_CONFIG.uploads.maxFileSizeBytes) {
    throw new Error(
      `File size must be between 1 byte and ${SYSTEM_CONFIG.uploads.maxFileSizeBytes / (1024 * 1024)} MB`
    );
  }
  if (!(SYSTEM_CONFIG.uploads.allowedMimeTypes as readonly string[]).includes(file.type)) {
    throw new Error(`Unsupported file type: ${file.type}`);
  }
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

export async function savePrivateFile(
  businessId: string,
  fileName: string,
  buffer: Buffer
): Promise<{ storageKey: string; sha256Hash: string }> {
  const root = getStorageRoot();
  const safeBiz = businessId.replace(/[^a-zA-Z0-9-]/g, "");
  const bizDir = path.join(root, safeBiz);
  if (!fs.existsSync(bizDir)) {
    fs.mkdirSync(bizDir, { recursive: true });
  }

  const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");
  const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}-${sanitizeFileName(fileName)}`;
  const storageKey = `${safeBiz}/${uniqueName}`;
  const fullPath = path.join(root, storageKey);

  await fs.promises.writeFile(fullPath, buffer);
  return { storageKey, sha256Hash };
}

export async function readPrivateFile(storageKey: string): Promise<Buffer> {
  const root = getStorageRoot();
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root)) {
    throw new Error("Invalid storage path");
  }
  return fs.promises.readFile(resolved);
}

export async function deletePrivateFile(storageKey: string): Promise<void> {
  const root = getStorageRoot();
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root)) {
    throw new Error("Invalid storage path");
  }
  if (fs.existsSync(resolved)) {
    await fs.promises.unlink(resolved);
  }
}
