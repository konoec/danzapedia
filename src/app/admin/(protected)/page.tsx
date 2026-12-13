import { redirect } from "next/navigation";
import { requireAdminPageSession } from "@/infrastructure/auth/page-session";

export const dynamic = "force-dynamic";

export default async function AdminIndexPage() {
  await requireAdminPageSession();
  redirect("/admin/eventos");
}
