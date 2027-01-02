"use client";
import type { ReactNode, RefObject } from "react";
import { FileText, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  MAX_IMPORT_CSV_BYTES,
  MAX_IMPORT_FILES_PER_BATCH,
  formatMegabytes,
} from "@/lib/imports/import-limits";
import { cn } from "@/lib/utils";
type UploadDropzoneFile = {
  id: string;
  fileName: string;
  parsed: {
    shotCount: number;
    exportedAtIso: string | null;
    detectedDistanceUnit: string;
    warnings?: string[];
  };
};
type ReadProgress = { fileName: string; loaded: number; total: number } | null;
export function UploadDropzone({
  disabled = false,
  fileInputRef,
  isDragging,
  readProgress,
  files,
  receipt,
  sample = false,
  setIsDragging,
  onFilesSelected,
  onClear,
  onRemoveFile,
  errors = [],
  onRetry,
  onDismissError,
}: {
  disabled?: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  isDragging: boolean;
  readProgress: ReadProgress;
  files: UploadDropzoneFile[];
  receipt?: ReactNode;
  sample?: boolean;
  setIsDragging: (value: boolean) => void;
  onFilesSelected: (files: FileList | File[]) => void | Promise<void>;
  onClear: () => void;
  onRemoveFile: (id: string) => void;
  errors?: Array<{ id: string; file: File; message: string }>;
  onRetry?: (file: File) => void | Promise<void>;
  onDismissError?: (id: string) => void;
}) {
  const reading = sample || disabled || Boolean(readProgress);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3" data-import-upload-table>
      <input
        ref={fileInputRef}
        id="csv-file"
        aria-label="Choose CSV files"
        className="hidden"
        type="file"
        disabled={reading}
        accept=".csv,text/csv"
        multiple
        onChange={(event) => {
          const selected = Array.from(event.currentTarget.files ?? []);
          void onFilesSelected(selected);
          event.currentTarget.value = "";
        }}
      />
      <div
        data-csv-dropzone
        onDragOver={(event) => {
          event.preventDefault();
          if (!reading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          if (!reading) void onFilesSelected(event.dataTransfer.files);
        }}
        className={cn(
          "grid min-w-0 grid-cols-1 gap-3 rounded-xl",
          !receipt &&
            "place-items-center border border-dashed border-primary/45 bg-primary/[.035] p-5 text-center sm:py-8",
          isDragging && "ring-2 ring-primary bg-primary/5",
        )}
      >
        {receipt ?? <UploadCloud className="size-9 text-primary" aria-hidden />}
        {!sample ? (
          <div
            className={cn(
              "flex flex-wrap items-center justify-center gap-3",
              receipt && "justify-start",
            )}
          >
            <Button
              type="button"
              variant={receipt ? "outline" : "default"}
              className="min-h-12"
              disabled={reading}
              onClick={() => fileInputRef.current?.click()}
            >
              {receipt ? "Add CSV files" : "Choose CSV files"}
            </Button>
            <p className="text-sm text-muted-foreground">
              Or drop files here. Up to {MAX_IMPORT_FILES_PER_BATCH} CSV files,{" "}
              {formatMegabytes(MAX_IMPORT_CSV_BYTES)} each.
            </p>
          </div>
        ) : null}
      </div>
      {readProgress ? (
        <div role="status" className="rounded-xl border border-border p-3">
          <p className="[overflow-wrap:anywhere] text-sm">
            Reading {readProgress.fileName} · {percent(readProgress)}%
          </p>
          <Progress
            aria-label={`Reading ${readProgress.fileName}`}
            value={percent(readProgress)}
            className="mt-2 h-2"
          />
        </div>
      ) : null}
      {errors.map((error) => (
        <div role="alert" key={error.id} className="rounded-xl border border-destructive/40 p-3">
          <p className="text-sm font-semibold [overflow-wrap:anywhere]">{error.file.name}</p>
          <p className="mt-1 text-sm text-destructive">{error.message}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {onRetry ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={reading}
                onClick={() => void onRetry?.(error.file)}
              >
                Retry file
              </Button>
            ) : null}
            {onDismissError ? (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                onClick={() => onDismissError?.(error.id)}
              >
                Dismiss error
              </Button>
            ) : null}
          </div>
        </div>
      ))}
      {files.length && !sample ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Selected files · {files.length}</h3>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              disabled={reading}
              onClick={onClear}
            >
              Clear batch
            </Button>
          </div>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {files.map((file) => (
              <li key={file.id} className="min-w-0 p-3 [overflow-wrap:anywhere]">
                <div className="flex items-start gap-2">
                  <FileText size={18} className="mt-1 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="[overflow-wrap:anywhere] text-sm font-semibold">
                      {file.fileName}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {file.parsed.shotCount} shots · {file.parsed.detectedDistanceUnit} ·{" "}
                      {file.parsed.exportedAtIso
                        ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(
                            new Date(file.parsed.exportedAtIso),
                          )
                        : "Date not detected"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="size-11 shrink-0"
                    disabled={reading}
                    aria-label={`Remove ${file.fileName}`}
                    onClick={() => onRemoveFile(file.id)}
                  >
                    <X size={16} />
                  </Button>
                </div>
                {file.parsed.warnings?.length ? (
                  <details className="mt-2">
                    <summary className="min-h-11 cursor-pointer py-2 text-sm">
                      {file.parsed.warnings.length} parse{" "}
                      {file.parsed.warnings.length === 1 ? "warning" : "warnings"}
                    </summary>
                    <ul className="list-disc space-y-1 pl-5 text-xs">
                      {file.parsed.warnings.map((warning, index) => (
                        <li key={index}>{warning}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
function percent(progress: NonNullable<ReadProgress>) {
  return progress.total > 0
    ? Math.min(100, Math.max(0, Math.round((progress.loaded / progress.total) * 100)))
    : 0;
}
