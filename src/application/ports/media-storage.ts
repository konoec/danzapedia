import type { DomainResult } from "@/domain";

export const MEDIA_UPLOAD_FOLDERS = ["afiches", "logos"] as const;
export type MediaUploadFolder = (typeof MEDIA_UPLOAD_FOLDERS)[number];

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;

export interface PresignedUploadRequest {
  folder: MediaUploadFolder;
  contentType: string;
  sizeBytes: number;
}

export interface PresignedUploadPayload {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresInSeconds: number;
}

export interface MediaStorage {
  isConfigured(): boolean;
  createPresignedUpload(
    request: PresignedUploadRequest,
  ): Promise<DomainResult<PresignedUploadPayload>>;
}
