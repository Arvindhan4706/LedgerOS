import { describe, expect, it } from "vitest";
import {
  deletePrivateFile,
  readPrivateFile,
  savePrivateFile,
  validateUploadFile,
} from "@/lib/storage";

describe("Gate 1: Private Storage Adapter", () => {
  it("rejects invalid file types and oversized files", () => {
    expect(() =>
      validateUploadFile({ name: "malware.exe", type: "application/x-msdownload", size: 1024 })
    ).toThrow(/Unsupported file type/);

    expect(() =>
      validateUploadFile({ name: "huge.pdf", type: "application/pdf", size: 100 * 1024 * 1024 })
    ).toThrow(/File size must be/);
  });

  it("prevents path traversal on read and delete", async () => {
    await expect(readPrivateFile("../../.env.local")).rejects.toThrow(/Invalid storage path/);
    await expect(deletePrivateFile("../secret.txt")).rejects.toThrow(/Invalid storage path/);
  });

  it("uploads, reads, and deletes a private file locally with randomized key", async () => {
    const payload = Buffer.from("LedgerOS private attachment");
    const { storageKey, sha256Hash } = await savePrivateFile("test-biz-1", "receipt.pdf", payload, "application/pdf");
    expect(storageKey).toContain("test-biz-1/");
    expect(sha256Hash).toHaveLength(64);

    const readBack = await readPrivateFile(storageKey);
    expect(readBack.toString("utf8")).toBe("LedgerOS private attachment");

    await deletePrivateFile(storageKey);
    await expect(readPrivateFile(storageKey)).rejects.toThrow();
  });
});
