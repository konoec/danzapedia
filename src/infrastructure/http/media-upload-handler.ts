import type {
  MediaStorage,
  MediaUploadFolder,
} from "@/application/ports/media-storage";
import { requireAdminSession } from "@/infrastructure/auth";
import type { AppContainer } from "@/infrastructure/container";

export async function handlePresignUploadPost(
  request: Request,
  container: AppContainer,
  mediaStorage: MediaStorage,
): Promise<Response> {
  const { auth, adminEmail } = container.getAuth();
  const guard = await requireAdminSession(auth, request.headers, adminEmail);
  if (!guard.ok) {
    return Response.json(
      { code: guard.code, message: guard.message },
      { status: guard.code === "UNAUTHORIZED" ? 401 : 403 },
    );
  }

  if (!mediaStorage.isConfigured()) {
    return Response.json(
      {
        code: "MEDIA_UPLOAD_NOT_CONFIGURED",
        message:
          "Cloudflare R2 upload is not configured. Paste an HTTPS image URL directly.",
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { code: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object") {
    return Response.json(
      { code: "INVALID_BODY", message: "Request payload must be an object." },
      { status: 400 },
    );
  }

  const record = body as Record<string, unknown>;
  const folder =
    typeof record.folder === "string"
      ? (record.folder as MediaUploadFolder)
      : ("" as MediaUploadFolder);
  const contentType =
    typeof record.contentType === "string" ? record.contentType : "";
  const sizeBytes =
    typeof record.sizeBytes === "number" ? record.sizeBytes : NaN;

  const result = await mediaStorage.createPresignedUpload({
    folder,
    contentType,
    sizeBytes,
  });

  if (!result.ok) {
    const first = result.errors[0];
    return Response.json(
      {
        code: first?.code ?? "VALIDATION_ERROR",
        message: first?.message ?? "Invalid upload request.",
      },
      { status: 400 },
    );
  }

  return Response.json(result.value, { status: 200 });
}
