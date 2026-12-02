"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ItemImage } from "@/components/catalogue/ItemImage";
import {
  IMAGE_ACCEPT,
  formatFileSize,
  prepareImageFile,
  validateImageFile,
} from "@/lib/image-utils";

interface ImageUploaderProps {
  value?: string;
  onChange: (value: string | undefined) => void;
  itemName?: string;
  label?: string;
  hint?: string;
  className?: string;
}

interface FileMeta {
  name: string;
  size: number;
}

/**
 * Drag-and-drop / click-to-upload image picker with live preview, a simulated
 * upload progress bar, format validation and replace/remove controls.
 */
export function ImageUploader({
  value,
  onChange,
  itemName,
  label,
  hint,
  className,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const progressTimer = useRef<number | null>(null);
  const dragDepth = useRef(0);

  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<FileMeta | null>(null);

  const uploading = progress !== null;

  useEffect(() => {
    return () => {
      if (progressTimer.current !== null) {
        window.clearInterval(progressTimer.current);
      }
    };
  }, []);

  const openPicker = useCallback(() => {
    if (!uploading) inputRef.current?.click();
  }, [uploading]);

  const handleFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;

      const validationError = validateImageFile(file);
      if (validationError) {
        setError(validationError);
        return;
      }

      setError(null);
      setProgress(8);

      progressTimer.current = window.setInterval(() => {
        setProgress((current) =>
          current === null ? current : Math.min(current + 11, 90)
        );
      }, 90);

      try {
        const dataUrl = await prepareImageFile(file);
        // Keep the progress state visible long enough to read for small files.
        await new Promise((resolve) => window.setTimeout(resolve, 320));
        setProgress(100);
        await new Promise((resolve) => window.setTimeout(resolve, 220));
        onChange(dataUrl);
        setMeta({ name: file.name, size: file.size });
      } catch {
        setError("We could not read that image. Please try another file.");
      } finally {
        if (progressTimer.current !== null) {
          window.clearInterval(progressTimer.current);
          progressTimer.current = null;
        }
        setProgress(null);
      }
    },
    [onChange]
  );

  const handleRemove = () => {
    setError(null);
    setMeta(null);
    onChange(undefined);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    if (uploading) return;
    void handleFile(event.dataTransfer.files?.[0]);
  };

  return (
    <div className={cn("space-y-2", className)}>
      {label && <Label>{label}</Label>}

      <div
        role="button"
        tabIndex={0}
        aria-label="Upload item image"
        aria-disabled={uploading}
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPicker();
          }
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          dragDepth.current += 1;
          if (!uploading) setIsDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!uploading) event.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setIsDragging(false);
        }}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col gap-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 transition-colors sm:flex-row sm:items-center",
          !uploading && "cursor-pointer hover:border-slate-300 hover:bg-slate-50",
          isDragging && "border-primary bg-primary/5",
          uploading && "cursor-default"
        )}
      >
        <div className="relative shrink-0">
          <ItemImage
            src={value}
            name={itemName}
            size="xl"
            className="h-24 w-24 bg-white"
          />
          {uploading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg bg-white/85 px-2 backdrop-blur-sm">
              <span className="text-[11px] font-medium tabular-nums text-slate-700">
                {progress}%
              </span>
              <span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200">
                <span
                  className="block h-full rounded-full bg-primary transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1 text-center sm:text-left">
          {uploading ? (
            <>
              <p className="text-sm font-medium text-slate-700">Uploading image…</p>
              <p className="text-xs text-slate-500">
                Preparing your preview. This will only take a moment.
              </p>
            </>
          ) : value ? (
            <>
              <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-slate-700 sm:justify-start">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Image ready
              </p>
              <p className="truncate text-xs text-slate-500">
                {meta
                  ? `${meta.name} · ${formatFileSize(meta.size)}`
                  : "Current item image · replace or remove it below."}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-slate-700">
                Drag &amp; drop an image here
              </p>
              <p className="text-xs text-slate-500">
                or click to browse · JPG, JPEG, PNG or WEBP · up to 5 MB
              </p>
            </>
          )}
          {hint && !uploading && (
            <p className="text-[11px] text-slate-400">{hint}</p>
          )}
        </div>

        <div
          className="flex shrink-0 items-center justify-center gap-2"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 bg-white"
            disabled={uploading}
            onClick={openPicker}
          >
            {value ? (
              <>
                <RefreshCw className="h-3.5 w-3.5" /> Replace
              </>
            ) : (
              <>
                <UploadCloud className="h-3.5 w-3.5" /> Upload
              </>
            )}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Remove image"
              className="h-8 w-8"
              disabled={uploading}
              onClick={handleRemove}
            >
              <Trash2 className="h-4 w-4 text-red-500" />
            </Button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          className="hidden"
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            void handleFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>

      {error && (
        <p className="flex items-start gap-1.5 text-xs text-red-600" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
