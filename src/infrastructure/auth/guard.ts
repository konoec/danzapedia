import { type AppAuth, normalizeEmail } from "./auth";

export interface AdminActor {
  id: string;
  email: string;
  name: string;
}

export interface AdminSessionContext {
  user: AdminActor;
  session: {
    id: string;
    token: string;
    expiresAt: Date;
  };
}

export type AdminSessionGuardResult =
  | { ok: true; value: AdminSessionContext }
  | { ok: false; code: "UNAUTHORIZED" | "FORBIDDEN"; message: string };

export async function requireAdminSession(
  auth: AppAuth,
  headers: Headers,
  adminEmail: string,
): Promise<AdminSessionGuardResult> {
  const sessionData = await auth.api.getSession({ headers });
  if (!sessionData?.user || !sessionData.session) {
    return {
      ok: false,
      code: "UNAUTHORIZED",
      message: "Admin authentication is required.",
    };
  }

  const expectedEmail = normalizeEmail(adminEmail);
  const actualEmail = normalizeEmail(sessionData.user.email);
  if (!expectedEmail || actualEmail !== expectedEmail) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Authenticated user is not the configured administrator.",
    };
  }

  return {
    ok: true,
    value: {
      user: {
        id: sessionData.user.id,
        email: actualEmail,
        name: sessionData.user.name,
      },
      session: {
        id: sessionData.session.id,
        token: sessionData.session.token,
        expiresAt: new Date(sessionData.session.expiresAt),
      },
    },
  };
}
