import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { SYSTEM_CONFIG } from "./config";

function getSupabaseStorageConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim();
  if (url && key && bucket) {
    return { url, key, bucket };
  }
  return null;
}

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
  buffer: Buffer,
  mimeType = "application/octet-stream"
): Promise<{ storageKey: string; sha256Hash: string }> {
  const safeBiz = businessId.replace(/[^a-zA-Z0-9-]/g, "");
  const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");
  const uniqueName = `${Date.now()}-${crypto.randomBytes(12).toString("hex")}-${sanitizeFileName(fileName)}`;
  const storageKey = `${safeBiz}/${uniqueName}`;

  const sb = getSupabaseStorageConfig();
  if (sb) {
    const res = await fetch(`${sb.url}/storage/v1/object/${sb.bucket}/${storageKey}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sb.key}`,
        apikey: sb.key,
        "Content-Type": mimeType,
        "x-upsert": "false",
      },
      body: new Uint8Array(buffer),
    });
    if (!res.ok) {
      throw new Error(`Supabase storage upload failed (${res.status})`);
    }
    return { storageKey, sha256Hash };
  }

  const root = getStorageRoot();
  const bizDir = path.join(root, safeBiz);
  if (!fs.existsSync(bizDir)) {
    fs.mkdirSync(bizDir, { recursive: true });
  }
  const fullPath = path.join(root, storageKey);
  await fs.promises.writeFile(fullPath, buffer);
  return { storageKey, sha256Hash };
}

export async function readPrivateFile(storageKey: string): Promise<Buffer> {
  if (!storageKey || storageKey.includes("..")) {
    throw new Error("Invalid storage path");
  }

  const sb = getSupabaseStorageConfig();
  if (sb) {
    const res = await fetch(`${sb.url}/storage/v1/object/authenticated/${sb.bucket}/${storageKey}`, {
      headers: {
        Authorization: `Bearer ${sb.key}`,
        apikey: sb.key,
      },
    });
    if (!res.ok) {
      throw new Error(`Supabase storage read failed (${res.status})`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  const root = getStorageRoot();
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root)) {
    throw new Error("Invalid storage path");
  }
  return fs.promises.readFile(resolved);
}

export async function deletePrivateFile(storageKey: string): Promise<void> {
  if (!storageKey || storageKey.includes("..")) {
    throw new Error("Invalid storage path");
  }

  const sb = getSupabaseStorageConfig();
  if (sb) {
    await fetch(`${sb.url}/storage/v1/object/${sb.bucket}/${storageKey}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${sb.key}`,
        apikey: sb.key,
      },
    });
    return;
  }

  const root = getStorageRoot();
  const resolved = path.resolve(root, storageKey);
  if (resolved.startsWith(root) && fs.existsSync(resolved)) {
    await fs.promises.unlink(resolved);
  }
}
