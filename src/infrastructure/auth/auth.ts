import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import type { AppDb } from "@/infrastructure/db/client";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "@/infrastructure/db/schema";

export interface AuthConfig {
  secret: string;
  baseURL: string;
  adminEmail: string;
  enableNextCookiesPlugin?: boolean;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function resolveAuthConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): AuthConfig {
  const secret = env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET environment variable must be at least 32 characters long.",
    );
  }

  const baseURL = (env.BETTER_AUTH_URL ?? "http://localhost:3000").trim();
  const adminEmail = env.ADMIN_EMAIL?.trim();
  if (!adminEmail) {
    throw new Error("ADMIN_EMAIL environment variable is required.");
  }

  return {
    secret,
    baseURL,
    adminEmail: normalizeEmail(adminEmail),
    enableNextCookiesPlugin: true,
  };
}

export function createAuth(db: AppDb, config: AuthConfig) {
  const allowedAdminEmail = normalizeEmail(config.adminEmail);
  const plugins =
    config.enableNextCookiesPlugin === false ? [] : [nextCookies()];

  return betterAuth({
    secret: config.secret,
    baseURL: config.baseURL,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: authUsers,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (normalizeEmail(user.email) !== allowedAdminEmail) {
              return false;
            }
            return {
              data: {
                ...user,
                email: allowedAdminEmail,
              },
            };
          },
        },
      },
    },
    plugins,
  });
}

export type AppAuth = ReturnType<typeof createAuth>;
