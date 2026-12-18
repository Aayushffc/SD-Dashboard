import { prisma } from "@/lib/prisma";
import type { StorageProvider } from "@/generated/prisma/enums";

export interface StoredFileInput {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  documentId?: string;
  uploadedById?: string;
}

export interface StoredFileResult {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: StorageProvider;
  storageKey: string;
}

export interface StorageAdapter {
  readonly provider: StorageProvider;
  saveFile(input: StoredFileInput): Promise<StoredFileResult>;
  getFileBytes(attachmentId: string): Promise<Buffer | null>;
  deleteFile(attachmentId: string): Promise<void>;
}

class DatabaseStorageAdapter implements StorageAdapter {
  readonly provider: StorageProvider = "DATABASE";

  async saveFile(input: StoredFileInput): Promise<StoredFileResult> {
    const storageKey = `db/${Date.now()}-${input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const record = await prisma.attachment.create({
      data: {
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.buffer.byteLength,
        storageProvider: "DATABASE",
        storageKey,
        contentBytes: new Uint8Array(input.buffer),
        documentId: input.documentId,
        uploadedById: input.uploadedById,
      },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        storageProvider: true,
        storageKey: true,
      },
    });
    return record;
  }

  async getFileBytes(attachmentId: string): Promise<Buffer | null> {
    const record = await prisma.attachment.findUnique({
      where: { id: attachmentId },
      select: { contentBytes: true },
    });
    return record?.contentBytes ? Buffer.from(record.contentBytes) : null;
  }

  async deleteFile(attachmentId: string): Promise<void> {
    await prisma.attachment.delete({ where: { id: attachmentId } });
  }
}

/**
 * Storage factory designed so AWS S3 can be plugged in post-Phase 0
 * by implementing StorageAdapter without changing application call sites.
 */
export function getStorageAdapter(): StorageAdapter {
  const configured = process.env.STORAGE_PROVIDER?.toUpperCase();
  if (configured === "S3") {
    throw new Error(
      "S3 storage adapter is reserved for post-Phase 0 infrastructure. Set STORAGE_PROVIDER=database for Phase 0."
    );
  }
  return new DatabaseStorageAdapter();
}
