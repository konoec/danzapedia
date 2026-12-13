import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { AdminSessionContext } from "@/infrastructure/auth";
import { getAppContainer } from "@/infrastructure/container";
import { getVerifiedAdminSession } from "@/infrastructure/http/admin-action-executor";

export const getCachedAdminSession = cache(
  async (): Promise<AdminSessionContext | null> => {
    return getVerifiedAdminSession(getAppContainer(), await headers());
  },
);

export async function requireAdminPageSession(): Promise<AdminSessionContext> {
  const session = await getCachedAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  return session;
}
