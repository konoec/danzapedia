import { createHash, createHmac, randomUUID } from "node:crypto";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  type AllowedImageMimeType,
  MAX_IMAGE_UPLOAD_BYTES,
  MEDIA_UPLOAD_FOLDERS,
  type MediaStorage,
  type MediaUploadFolder,
  type PresignedUploadPayload,
  type PresignedUploadRequest,
} from "@/application/ports/media-storage";
import { type DomainResult, failSingle, ok } from "@/domain";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl: string;
  expiresInSeconds?: number;
}

export interface R2ClockOptions {
  now?: () => Date;
  idGenerator?: () => string;
}

const MIME_TO_EXTENSION: Record<AllowedImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const DEFAULT_EXPIRES_SECONDS = 300;
const R2_REGION = "auto";
const R2_SERVICE = "s3";

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeS3Path(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeRfc3986(segment))
    .join("/");
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  const hour = pad(date.getUTCHours());
  const minute = pad(date.getUTCMinutes());
  const second = pad(date.getUTCSeconds());
  const dateStamp = `${year}${month}${day}`;
  return {
    dateStamp,
    amzDate: `${dateStamp}T${hour}${minute}${second}Z`,
  };
}

function isAllowedFolder(value: string): value is MediaUploadFolder {
  return (MEDIA_UPLOAD_FOLDERS as readonly string[]).includes(value);
}

function isAllowedMimeType(value: string): value is AllowedImageMimeType {
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(value);
}

export class R2MediaStorage implements MediaStorage {
  private readonly now: () => Date;
  private readonly idGenerator: () => string;

  constructor(
    private readonly config: R2Config | null,
    options: R2ClockOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? (() => randomUUID());
  }

  isConfigured(): boolean {
    return this.config !== null;
  }

  async createPresignedUpload(
    request: PresignedUploadRequest,
  ): Promise<DomainResult<PresignedUploadPayload>> {
    if (!this.config) {
      return failSingle(
        "media",
        "MEDIA_UPLOAD_NOT_CONFIGURED",
        "Cloudflare R2 storage is not configured. Use an HTTPS image URL instead.",
      );
    }

    if (!isAllowedFolder(request.folder)) {
      return failSingle(
        "folder",
        "INVALID_FOLDER",
        `Upload folder must be one of: ${MEDIA_UPLOAD_FOLDERS.join(", ")}.`,
      );
    }

    const normalizedMime = request.contentType.trim().toLowerCase();
    if (!isAllowedMimeType(normalizedMime)) {
      return failSingle(
        "contentType",
        "UNSUPPORTED_MEDIA_TYPE",
        `Unsupported image type "${request.contentType}". Allowed: ${ALLOWED_IMAGE_MIME_TYPES.join(", ")}.`,
      );
    }

    if (
      !Number.isFinite(request.sizeBytes) ||
      request.sizeBytes <= 0 ||
      request.sizeBytes > MAX_IMAGE_UPLOAD_BYTES
    ) {
      return failSingle(
        "sizeBytes",
        "FILE_TOO_LARGE",
        `Image size must be between 1 byte and ${MAX_IMAGE_UPLOAD_BYTES} bytes (5 MB).`,
      );
    }

    const timestamp = this.now();
    const { amzDate, dateStamp } = formatAmzDate(timestamp);
    const year = String(timestamp.getUTCFullYear());
    const month = String(timestamp.getUTCMonth() + 1).padStart(2, "0");
    const ext = MIME_TO_EXTENSION[normalizedMime];
    const key = `${request.folder}/${year}/${month}/${this.idGenerator()}.${ext}`;

    const expiresInSeconds =
      this.config.expiresInSeconds ?? DEFAULT_EXPIRES_SECONDS;
    const host = `${this.config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeS3Path(`${this.config.bucketName}/${key}`)}`;
    const credentialScope = `${dateStamp}/${R2_REGION}/${R2_SERVICE}/aws4_request`;
    const signedHeaders = "content-type;host";

    const queryEntries: Array<[string, string]> = [
      ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
      ["X-Amz-Credential", `${this.config.accessKeyId}/${credentialScope}`],
      ["X-Amz-Date", amzDate],
      ["X-Amz-Expires", String(expiresInSeconds)],
      ["X-Amz-SignedHeaders", signedHeaders],
    ];
    queryEntries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

    const canonicalQueryString = queryEntries
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join("&");

    const canonicalHeaders = `content-type:${normalizedMime}\nhost:${host}\n`;
    const canonicalRequest = [
      "PUT",
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      "UNSIGNED-PAYLOAD",
    ].join("\n");

    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");

    const kDate = hmacSha256(`AWS4${this.config.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, R2_REGION);
    const kService = hmacSha256(kRegion, R2_SERVICE);
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = hmacSha256(kSigning, stringToSign).toString("hex");

    const uploadUrl = `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
    const publicUrl = `${this.config.publicBaseUrl.replace(/\/+$/, "")}/${key}`;

    return ok({
      uploadUrl,
      publicUrl,
      key,
      method: "PUT",
      headers: {
        "Content-Type": normalizedMime,
      },
      expiresInSeconds,
    });
  }
}

export function createR2MediaStorageFromEnv(
  env: Record<string, string | undefined> = process.env,
): R2MediaStorage {
  const accountId = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = env.R2_BUCKET_NAME?.trim();
  const publicBaseUrl = env.R2_PUBLIC_URL?.trim();

  if (
    !accountId ||
    !accessKeyId ||
    !secretAccessKey ||
    !bucketName ||
    !publicBaseUrl
  ) {
    return new R2MediaStorage(null);
  }

  return new R2MediaStorage({
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicBaseUrl,
  });
}
