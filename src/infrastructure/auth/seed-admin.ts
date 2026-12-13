import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import type { AppDb } from "@/infrastructure/db/client";
import { authAccounts, authUsers } from "@/infrastructure/db/schema";
import { normalizeEmail } from "./auth";

export interface SeedAdminInput {
  email: string;
  password: string;
  name: string;
}

export interface SeedAdminResult {
  status: "created" | "updated";
  userId: string;
  email: string;
}

export async function seedAdminUser(
  db: AppDb,
  input: SeedAdminInput,
): Promise<SeedAdminResult> {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();
  const password = input.password;

  if (!email || !email.includes("@")) {
    throw new Error("A valid ADMIN_EMAIL is required.");
  }
  if (!name) {
    throw new Error("ADMIN_NAME must not be empty.");
  }
  if (!password || password.length < 8) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters long.");
  }

  const existingUsers = await db.select().from(authUsers);
  const matchingUser = existingUsers.find(
    (u) => normalizeEmail(u.email) === email,
  );
  const foreignUser = existingUsers.find(
    (u) => normalizeEmail(u.email) !== email,
  );

  if (foreignUser) {
    throw new Error(
      `Single-admin invariant violation: existing admin "${foreignUser.email}" conflicts with "${email}".`,
    );
  }

  const hashedPassword = await hashPassword(password);
  const now = new Date();

  if (matchingUser) {
    await db
      .update(authUsers)
      .set({
        name,
        emailVerified: true,
        updatedAt: now,
      })
      .where(eq(authUsers.id, matchingUser.id));

    const existingAccounts = await db
      .select()
      .from(authAccounts)
      .where(
        and(
          eq(authAccounts.userId, matchingUser.id),
          eq(authAccounts.providerId, "credential"),
        ),
      )
      .limit(1);

    if (existingAccounts[0]) {
      await db
        .update(authAccounts)
        .set({
          password: hashedPassword,
          updatedAt: now,
        })
        .where(eq(authAccounts.id, existingAccounts[0].id));
    } else {
      await db.insert(authAccounts).values({
        id: randomUUID(),
        accountId: matchingUser.id,
        providerId: "credential",
        userId: matchingUser.id,
        password: hashedPassword,
        createdAt: now,
        updatedAt: now,
      });
    }

    return {
      status: "updated",
      userId: matchingUser.id,
      email,
    };
  }

  const userId = randomUUID();
  await db.insert(authUsers).values({
    id: userId,
    name,
    email,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(authAccounts).values({
    id: randomUUID(),
    accountId: userId,
    providerId: "credential",
    userId,
    password: hashedPassword,
    createdAt: now,
    updatedAt: now,
  });

  return {
    status: "created",
    userId,
    email,
  };
}
