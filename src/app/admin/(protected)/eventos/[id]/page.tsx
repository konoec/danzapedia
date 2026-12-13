import Link from "next/link";
import { notFound } from "next/navigation";
import { CoberturasManager } from "@/components/admin/coberturas-manager";
import { EventoForm } from "@/components/admin/evento-form";
import { requireAdminPageSession } from "@/infrastructure/auth/page-session";
import { getAppContainer } from "@/infrastructure/container";
import { formatLimaDateTimeInput } from "@/infrastructure/http/admin-action-executor";

export const dynamic = "force-dynamic";

interface AdminEventoDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEventoDetailPage({
  params,
}: AdminEventoDetailPageProps) {
  await requireAdminPageSession();
  const { id } = await params;
  const container = getAppContainer();
  const detail = await container.adminEventoService.getById(id);
  if (!detail) {
    notFound();
  }

  const [departamentos, initialProvincias, initialDistritos, productoras] =
    await Promise.all([
      container.ubigeoQueryService.listDepartamentos(),
      detail.ubicacion
        ? container.ubigeoQueryService.listProvincias(
            detail.ubicacion.departamento.codigo,
          )
        : Promise.resolve([]),
      detail.ubicacion
        ? container.ubigeoQueryService.listDistritos(
            detail.ubicacion.provincia.codigo,
          )
        : Promise.resolve([]),
      container.adminProductoraService.listAll(),
    ]);

  return (
    <div className="space-y-6">
      <Link
        href="/admin/eventos"
        className="inline-block text-sm text-muted-foreground hover:text-foreground"
      >
        ← Volver al listado de eventos
      </Link>

      <EventoForm
        mode="edit"
        evento={detail.evento}
        initialFechaInicioLocal={formatLimaDateTimeInput(
          detail.evento.fecha_inicio,
        )}
        initialFechaFinLocal={formatLimaDateTimeInput(detail.evento.fecha_fin)}
        departamentos={departamentos}
        initialLocation={detail.ubicacion}
        initialProvincias={initialProvincias}
        initialDistritos={initialDistritos}
        r2UploadEnabled={container.mediaStorage.isConfigured()}
      />

      <CoberturasManager
        eventoId={detail.evento.id}
        coberturas={detail.coberturas}
        productoras={productoras}
        tieneEnVivo={detail.tiene_en_vivo}
      />
    </div>
  );
}
