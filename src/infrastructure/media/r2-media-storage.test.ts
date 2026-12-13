import { afterEach, describe, expect, it } from "vitest";
import { type AuthConfig, seedAdminUser } from "@/infrastructure/auth";
import { createAppContainer } from "@/infrastructure/container";
import { createTestDb, type TestDbHandle } from "@/infrastructure/db/test-db";
import { handlePresignUploadPost } from "@/infrastructure/http/media-upload-handler";
import {
  createR2MediaStorageFromEnv,
  R2MediaStorage,
} from "./r2-media-storage";

const TEST_ADMIN_EMAIL = "admin@danzapedia.pe";
const TEST_ADMIN_PASSWORD = "SuperSecurePassword123!";
const TEST_AUTH_CONFIG: AuthConfig = {
  secret: "test-secret-key-at-least-32-characters-long-for-better-auth",
  baseURL: "http://localhost:3000",
  adminEmail: TEST_ADMIN_EMAIL,
  enableNextCookiesPlugin: false,
};

let handle: TestDbHandle | null = null;

async function setupAuthEnv() {
  handle = await createTestDb();
  await seedAdminUser(handle.db, {
    email: TEST_ADMIN_EMAIL,
    password: TEST_ADMIN_PASSWORD,
    name: "Admin",
  });
  const container = createAppContainer(handle.db, TEST_AUTH_CONFIG);
  const { auth } = container.getAuth();
  const loginRes = await auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: TEST_ADMIN_EMAIL,
        password: TEST_ADMIN_PASSWORD,
      }),
    }),
  );
  const rawCookie = loginRes.headers.get("set-cookie") ?? "";
  const sessionCookie = rawCookie
    .split(",")
    .map((part) => part.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");

  return {
    container,
    sessionCookie,
  };
}

afterEach(async () => {
  if (handle) {
    await handle.close();
    handle = null;
  }
});

describe("T4 — Optional Cloudflare R2 MediaStorage & protected presign endpoint", () => {
  it("reports unconfigured when R2 env vars are absent and signs deterministic SigV4 PUT URLs when configured", async () => {
    const unconfigured = createR2MediaStorageFromEnv({});
    expect(unconfigured.isConfigured()).toBe(false);

    const storage = new R2MediaStorage(
      {
        accountId: "acc123456",
        accessKeyId: "AKIAEXAMPLEKEY",
        secretAccessKey: "super-secret-r2-key",
        bucketName: "danzapedia-media",
        publicBaseUrl: "https://media.danzapedia.pe/",
      },
      {
        now: () => new Date("2026-12-13T18:00:00.000Z"),
        idGenerator: () => "fixed-uuid-1234",
      },
    );

    expect(storage.isConfigured()).toBe(true);

    // Rejects unsupported MIME type
    const badMime = await storage.createPresignedUpload({
      folder: "afiches",
      contentType: "application/pdf",
      sizeBytes: 1024,
    });
    expect(badMime.ok).toBe(false);
    if (!badMime.ok) {
      expect(badMime.errors[0]?.code).toBe("UNSUPPORTED_MEDIA_TYPE");
    }

    // Rejects oversized file (> 5 MB)
    const tooLarge = await storage.createPresignedUpload({
      folder: "logos",
      contentType: "image/png",
      sizeBytes: 6 * 1024 * 1024,
    });
    expect(tooLarge.ok).toBe(false);
    if (!tooLarge.ok) {
      expect(tooLarge.errors[0]?.code).toBe("FILE_TOO_LARGE");
    }

    // Valid image produces SigV4 presigned PUT URL + public URL
    const valid = await storage.createPresignedUpload({
      folder: "afiches",
      contentType: "image/webp",
      sizeBytes: 240_000,
    });
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;

    expect(valid.value.key).toBe("afiches/2026/12/fixed-uuid-1234.webp");
    expect(valid.value.publicUrl).toBe(
      "https://media.danzapedia.pe/afiches/2026/12/fixed-uuid-1234.webp",
    );
    expect(valid.value.method).toBe("PUT");
    expect(valid.value.headers["Content-Type"]).toBe("image/webp");

    const parsedUrl = new URL(valid.value.uploadUrl);
    expect(parsedUrl.origin).toBe("https://acc123456.r2.cloudflarestorage.com");
    expect(parsedUrl.pathname).toBe(
      "/danzapedia-media/afiches/2026/12/fixed-uuid-1234.webp",
    );
    expect(parsedUrl.searchParams.get("X-Amz-Algorithm")).toBe(
      "AWS4-HMAC-SHA256",
    );
    expect(parsedUrl.searchParams.get("X-Amz-Credential")).toBe(
      "AKIAEXAMPLEKEY/20261213/auto/s3/aws4_request",
    );
    expect(parsedUrl.searchParams.get("X-Amz-Date")).toBe("20261213T180000Z");
    expect(parsedUrl.searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-type;host",
    );
    expect(parsedUrl.searchParams.get("X-Amz-Signature")).toMatch(
      /^[a-f0-9]{64}$/,
    );
  });

  it("gates POST /api/admin/uploads/presign behind admin session and returns 503 when R2 is unconfigured", async () => {
    const { container, sessionCookie } = await setupAuthEnv();
    const configuredStorage = new R2MediaStorage({
      accountId: "acc123456",
      accessKeyId: "AKIAEXAMPLEKEY",
      secretAccessKey: "super-secret-r2-key",
      bucketName: "danzapedia-media",
      publicBaseUrl: "https://media.danzapedia.pe",
    });

    // 1. Unauthenticated -> 401
    const unauthRes = await handlePresignUploadPost(
      new Request("http://localhost:3000/api/admin/uploads/presign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          folder: "afiches",
          contentType: "image/jpeg",
          sizeBytes: 12000,
        }),
      }),
      container,
      configuredStorage,
    );
    expect(unauthRes.status).toBe(401);

    // 2. Authenticated + unconfigured storage -> 503
    const unconfiguredStorage = createR2MediaStorageFromEnv({});
    const unconfiguredRes = await handlePresignUploadPost(
      new Request("http://localhost:3000/api/admin/uploads/presign", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: sessionCookie,
        },
        body: JSON.stringify({
          folder: "afiches",
          contentType: "image/jpeg",
          sizeBytes: 12000,
        }),
      }),
      container,
      unconfiguredStorage,
    );
    expect(unconfiguredRes.status).toBe(503);
    const unconfiguredJson = await unconfiguredRes.json();
    expect(unconfiguredJson.code).toBe("MEDIA_UPLOAD_NOT_CONFIGURED");

    // 3. Authenticated + configured storage -> 200 with presigned URL
    const okRes = await handlePresignUploadPost(
      new Request("http://localhost:3000/api/admin/uploads/presign", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: sessionCookie,
        },
        body: JSON.stringify({
          folder: "logos",
          contentType: "image/png",
          sizeBytes: 50000,
        }),
      }),
      container,
      configuredStorage,
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.uploadUrl).toContain("r2.cloudflarestorage.com");
    expect(okJson.publicUrl).toContain("https://media.danzapedia.pe/logos/");
  });
});
