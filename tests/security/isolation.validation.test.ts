import { describe, expect, it } from "vitest";
import { deletePrivateFile, readPrivateFile, sanitizeFileName, validateUploadFile } from "@/lib/storage";

describe("Phase 3: Security & Input Sanitization", () => {
  it("sanitizes filenames and blocks path traversal", async () => {
    expect(sanitizeFileName("../../etc/passwd")).not.toContain("/");
    await expect(readPrivateFile("../../../.env.local")).rejects.toThrow(/Invalid storage path/);
    await expect(deletePrivateFile("..\\..\\secret")).rejects.toThrow(/Invalid storage path/);
  });

  it("rejects executable MIME types and zero-byte uploads", () => {
    expect(() => validateUploadFile({ name: "a.sh", type: "application/x-sh", size: 100 })).toThrow();
    expect(() => validateUploadFile({ name: "empty.pdf", type: "application/pdf", size: 0 })).toThrow();
  });
});
