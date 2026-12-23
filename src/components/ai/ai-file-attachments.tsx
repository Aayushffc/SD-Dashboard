"use client";

import { useRef, useState } from "react";
import { Eye, FileText, Loader2, Paperclip, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/shared/floating-toast";
import { cn } from "@/lib/utils";

export interface UploadedAiFile {
  name: string;
  mimeType: string;
  size: number;
  charCount: number;
  extractedText: string;
  truncated: boolean;
}

const ACCEPTED_TYPES =
  ".pdf,.docx,.txt,.md,.markdown,.vtt,.srt,.csv,.tsv,.json,.yaml,.yml,.xml,.html,.htm,.log,.ts,.tsx,.js,.jsx,.py,.sql,.prisma";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AiFileAttachments({
  files,
  onChange,
  disabled,
  helperText = "PDF, DOCX, TXT, MD, VTT, SRT, CSV, JSON, or code/log files (max 10 MB each)",
}: {
  files: UploadedAiFile[];
  onChange: (next: UploadedAiFile[]) => void;
  disabled?: boolean;
  helperText?: string;
}) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState<UploadedAiFile | null>(null);

  async function processFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0 || disabled) return;

    if (files.length + incoming.length > 8) {
      toast.error("You can attach up to 8 files at once.");
      return;
    }

    const formData = new FormData();
    for (const file of incoming) {
      formData.append("files", file);
    }

    setIsUploading(true);
    try {
      const res = await fetch("/api/ai/extract-files", {
        method: "POST",
        body: formData,
      });
      const payload = (await res.json()) as {
        files?: UploadedAiFile[];
        message?: string;
      };

      if (!res.ok || !payload.files) {
        toast.error(payload.message || "Failed to extract text from uploaded files.");
        return;
      }

      const merged = [...files];
      for (const extracted of payload.files) {
        const existingIdx = merged.findIndex((f) => f.name === extracted.name);
        if (existingIdx >= 0) {
          merged[existingIdx] = extracted;
        } else {
          merged.push(extracted);
        }
      }
      onChange(merged);
      toast.success(
        `Attached ${payload.files.length} file${payload.files.length === 1 ? "" : "s"} to AI context.`
      );
    } catch {
      toast.error("Unable to upload files right now. Please try again.");
    } finally {
      setIsUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  function handleRemove(name: string) {
    onChange(files.filter((f) => f.name !== name));
  }

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_TYPES}
        disabled={disabled || isUploading}
        onChange={(e) => {
          if (e.target.files) void processFiles(e.target.files);
        }}
        className="hidden"
      />

      {/* Compact Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled && !isUploading && e.dataTransfer.files.length > 0) {
            void processFiles(e.dataTransfer.files);
          }
        }}
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-dashed px-3.5 py-2.5 text-xs transition-colors",
          isDragging
            ? "border-brand bg-brand-subtle"
            : "border-border bg-muted/20 hover:border-foreground/25"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {isUploading ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-text" />
          ) : (
            <Upload className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0">
            <p className="font-medium text-foreground">
              {isUploading ? "Extracting file context..." : "Attach files for AI context"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">{helperText}</p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || isUploading}
          onClick={() => inputRef.current?.click()}
          className="h-7 shrink-0 text-[11px]"
        >
          <Paperclip className="mr-1.5 h-3 w-3" />
          Browse Files
        </Button>
      </div>

      {/* Attached Files List */}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((file) => (
            <div
              key={file.name}
              className="inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs"
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-brand-text" />
              <span className="max-w-[180px] truncate font-medium text-foreground">
                {file.name}
              </span>
              <span className="font-mono text-[10.5px] text-muted-foreground">
                {formatBytes(file.size)} · {file.charCount.toLocaleString()} chars
                {file.truncated ? " (trimmed)" : ""}
              </span>
              <button
                type="button"
                onClick={() => setPreviewFile(file)}
                className="cursor-pointer rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="Preview extracted text"
                aria-label={`Preview ${file.name}`}
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleRemove(file.name)}
                className="cursor-pointer rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                title="Remove file"
                aria-label={`Remove ${file.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Extracted Content Preview Dialog */}
      <Dialog
        open={Boolean(previewFile)}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          {previewFile && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">{previewFile.name}</DialogTitle>
                <DialogDescription className="text-xs">
                  {formatBytes(previewFile.size)} · {previewFile.charCount.toLocaleString()} extracted
                  characters passed to AI context
                  {previewFile.truncated ? " (trimmed to 30,000 chars)" : ""}
                </DialogDescription>
              </DialogHeader>
              <pre className="max-h-[55vh] overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-border bg-muted/30 p-4 font-mono text-[11.5px] leading-relaxed text-foreground">
                {previewFile.extractedText}
              </pre>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
