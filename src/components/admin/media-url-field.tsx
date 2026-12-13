"use client";

import { useState } from "react";
import type { MediaUploadFolder } from "@/application/ports/media-storage";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface MediaUrlFieldProps {
  id: string;
  name: string;
  label: string;
  folder: MediaUploadFolder;
  defaultValue?: string | null;
  r2UploadEnabled: boolean;
  error?: string;
}

export function MediaUrlField({
  id,
  name,
  label,
  folder,
  defaultValue,
  r2UploadEnabled,
  error,
}: MediaUrlFieldProps) {
  const [urlValue, setUrlValue] = useState(defaultValue ?? "");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    setUploading(true);

    try {
      const presignRes = await fetch("/api/admin/uploads/presign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          folder,
          contentType: file.type,
          sizeBytes: file.size,
        }),
      });

      const presignJson = (await presignRes.json()) as {
        uploadUrl?: string;
        publicUrl?: string;
        headers?: Record<string, string>;
        message?: string;
      };

      if (!presignRes.ok || !presignJson.uploadUrl || !presignJson.publicUrl) {
        setUploadError(
          presignJson.message ?? "No se pudo preparar la subida a R2.",
        );
        return;
      }

      const uploadRes = await fetch(presignJson.uploadUrl, {
        method: "PUT",
        headers: presignJson.headers ?? { "Content-Type": file.type },
        body: file,
      });

      if (!uploadRes.ok) {
        setUploadError("Error al subir la imagen a Cloudflare R2.");
        return;
      }

      setUrlValue(presignJson.publicUrl);
    } catch {
      setUploadError("Error de red al subir la imagen.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {r2UploadEnabled ? (
          <label className="cursor-pointer text-xs font-medium text-primary underline-offset-4 hover:underline">
            {uploading ? "Subiendo a R2..." : "Subir archivo (R2)"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => void handleFileSelect(e.target.files?.[0])}
            />
          </label>
        ) : (
          <span className="text-xs text-muted-foreground">
            URL HTTPS directa (R2 opcional vía env vars)
          </span>
        )}
      </div>

      <Input
        id={id}
        name={name}
        type="url"
        value={urlValue}
        onChange={(e) => setUrlValue(e.target.value)}
        placeholder="https://..."
      />

      {urlValue ? (
        <a
          href={urlValue}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Ver imagen actual
        </a>
      ) : null}

      {uploadError ? (
        <p className="text-xs text-red-600">{uploadError}</p>
      ) : null}
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
