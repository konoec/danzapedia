import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { getAppContainer } from "@/infrastructure/container";
import {
  getVerifiedAdminSession,
  sanitizeAdminNextPath,
} from "@/infrastructure/http/admin-action-executor";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function AdminLoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeAdminNextPath(params.next);

  const session = await getVerifiedAdminSession(
    getAppContainer(),
    await headers(),
  );
  if (session) {
    redirect(nextPath);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <LoginForm nextPath={nextPath} />
    </main>
  );
}
