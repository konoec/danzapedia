import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { getCachedAdminSession } from "@/infrastructure/auth/page-session";
import { sanitizeAdminNextPath } from "@/infrastructure/http/admin-action-executor";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function AdminLoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeAdminNextPath(params.next);

  const session = await getCachedAdminSession();
  if (session) {
    redirect(nextPath);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <LoginForm nextPath={nextPath} />
    </main>
  );
}
