import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import {
  authAccounts,
  authSessions,
  authUsers,
} from "@/infrastructure/db/schema";
import { createTestDb, type TestDbHandle } from "@/infrastructure/db/test-db";
import { createAuth, type AuthConfig } from "./auth";
import { requireAdminSession } from "./guard";
import { seedAdminUser } from "./seed-admin";

const TEST_ADMIN_EMAIL = "admin@danzapedia.pe";
const TEST_ADMIN_PASSWORD = "SuperSecurePassword123!";
const TEST_ADMIN_NAME = "Administrador Danzapedia";
const TEST_AUTH_CONFIG: AuthConfig = {
  secret: "test-secret-key-at-least-32-characters-long-for-better-auth",
  baseURL: "http://localhost:3000",
  adminEmail: TEST_ADMIN_EMAIL,
  enableNextCookiesPlugin: false,
};

let handle: TestDbHandle | null = null;

async function setupDb(): Promise<TestDbHandle> {
  handle = await createTestDb();
  return handle;
}

afterEach(async () => {
  if (handle) {
    await handle.close();
    handle = null;
  }
});

describe("Better Auth single-admin authentication (PGlite)", () => {
  it("seeds a single admin idempotently and rejects creating a second distinct admin", async () => {
    const { db } = await setupDb();

    const first = await seedAdminUser(db, {
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASSWORD,
      name: TEST_ADMIN_NAME,
    });
    expect(first.status).toBe("created");
    expect(first.email).toBe(TEST_ADMIN_EMAIL);

    const second = await seedAdminUser(db, {
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASSWORD,
      name: TEST_ADMIN_NAME,
    });
    expect(second.status).toBe("updated");

    const users = await db.select().from(authUsers);
    const accounts = await db.select().from(authAccounts);
    expect(users).toHaveLength(1);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.providerId).toBe("credential");
    expect(accounts[0]?.password).toBeTruthy();
    expect(accounts[0]?.password).not.toBe(TEST_ADMIN_PASSWORD);

    await expect(
      seedAdminUser(db, {
        email: "other-admin@danzapedia.pe",
        password: TEST_ADMIN_PASSWORD,
        name: "Intruso",
      }),
    ).rejects.toThrow(/single-admin/i);
  });

  it("blocks public sign-up, authenticates seeded admin, and enforces requireAdminSession", async () => {
    const { db } = await setupDb();
    await seedAdminUser(db, {
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASSWORD,
      name: TEST_ADMIN_NAME,
    });

    const auth = createAuth(db, TEST_AUTH_CONFIG);

    // 1. Public sign-up must be disabled
    const signUpRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "public-user@example.com",
          password: "SomePassword123!",
          name: "Public User",
        }),
      }),
    );
    expect(signUpRes.status).toBeGreaterThanOrEqual(400);
    const usersAfterSignUp = await db.select().from(authUsers);
    expect(usersAfterSignUp).toHaveLength(1);

    // 2. Invalid credentials must fail
    const badLoginRes = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: TEST_ADMIN_EMAIL,
          password: "WrongPassword123!",
        }),
      }),
    );
    expect(badLoginRes.status).toBe(401);

    // 3. Unauthenticated guard must return UNAUTHORIZED
    const unauthGuard = await requireAdminSession(
      auth,
      new Headers(),
      TEST_AUTH_CONFIG.adminEmail,
    );
    expect(unauthGuard.ok).toBe(false);
    if (!unauthGuard.ok) {
      expect(unauthGuard.code).toBe("UNAUTHORIZED");
    }

    // 4. Valid admin login emits session cookie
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
    expect(loginRes.status).toBe(200);
    const rawCookie = loginRes.headers.get("set-cookie");
    expect(rawCookie).toBeTruthy();

    const sessionCookie = rawCookie!
      .split(",")
      .map((part) => part.split(";")[0]?.trim())
      .filter(Boolean)
      .join("; ");

    // 5. Guard passes with valid admin session cookie
    const validGuard = await requireAdminSession(
      auth,
      new Headers({ cookie: sessionCookie }),
      TEST_AUTH_CONFIG.adminEmail,
    );
    expect(validGuard.ok).toBe(true);
    if (validGuard.ok) {
      expect(validGuard.value.user.email).toBe(TEST_ADMIN_EMAIL);
    }

    // 6. Guard rejects valid session whose email does not match ADMIN_EMAIL
    const mismatchedGuard = await requireAdminSession(
      auth,
      new Headers({ cookie: sessionCookie }),
      "different-admin@danzapedia.pe",
    );
    expect(mismatchedGuard.ok).toBe(false);
    if (!mismatchedGuard.ok) {
      expect(mismatchedGuard.code).toBe("FORBIDDEN");
    }

    // 7. Sessions cascade when user is deleted
    const sessionsBefore = await db.select().from(authSessions);
    expect(sessionsBefore.length).toBeGreaterThanOrEqual(1);
    await db.delete(authUsers).where(eq(authUsers.email, TEST_ADMIN_EMAIL));
    const sessionsAfter = await db.select().from(authSessions);
    expect(sessionsAfter).toHaveLength(0);
  });
});
