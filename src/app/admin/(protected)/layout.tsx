import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { adminLogoutAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { getAppContainer } from "@/infrastructure/container";
import { getVerifiedAdminSession } from "@/infrastructure/http/admin-action-executor";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getVerifiedAdminSession(
    getAppContainer(),
    await headers(),
  );
  if (!session) {
    redirect("/admin/login");
  }

  return (
    <div className="min-h-screen bg-muted/20">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link
              href="/admin/eventos"
              className="text-base font-semibold tracking-tight"
            >
              Danzapedia Admin
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              <Link
                href="/admin/eventos"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                Eventos
              </Link>
              <Link
                href="/admin/productoras"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                Productoras
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {session.user.email}
            </span>
            <form action={adminLogoutAction}>
              <Button type="submit" size="sm" variant="outline">
                Cerrar sesión
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
