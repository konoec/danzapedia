import Link from "next/link";
import { EventoForm } from "@/components/admin/evento-form";
import { requireAdminPageSession } from "@/infrastructure/auth/page-session";
import { getAppContainer } from "@/infrastructure/container";

export const dynamic = "force-dynamic";

export default async function AdminNuevoEventoPage() {
  await requireAdminPageSession();
  const container = getAppContainer();
  const departamentos = await container.ubigeoQueryService.listDepartamentos();

  return (
    <div className="space-y-4">
      <Link
        href="/admin/eventos"
        className="inline-block text-sm text-muted-foreground hover:text-foreground"
      >
        ← Volver al listado de eventos
      </Link>

      <EventoForm
        mode="create"
        departamentos={departamentos}
        initialLocation={null}
        initialProvincias={[]}
        initialDistritos={[]}
        r2UploadEnabled={container.mediaStorage.isConfigured()}
      />
    </div>
  );
}
