import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EVENTO_ESTADOS, type EventoEstado } from "@/domain";
import { requireAdminPageSession } from "@/infrastructure/auth/page-session";
import { getAppContainer } from "@/infrastructure/container";

export const dynamic = "force-dynamic";

interface AdminEventosPageProps {
  searchParams: Promise<{ estado?: string; page?: string }>;
}

const ESTADO_BADGE_VARIANT: Record<
  EventoEstado,
  "warning" | "success" | "destructive"
> = {
  BORRADOR: "warning",
  PUBLICADO: "success",
  CANCELADO: "destructive",
};

function formatLimaDate(date: Date | null): string {
  if (!date) return "Sin fecha";
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default async function AdminEventosPage({
  searchParams,
}: AdminEventosPageProps) {
  await requireAdminPageSession();

  const params = await searchParams;
  const estado =
    params.estado &&
    (EVENTO_ESTADOS as readonly string[]).includes(params.estado)
      ? (params.estado as EventoEstado)
      : undefined;
  const parsedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const { adminEventoService } = getAppContainer();
  const result = await adminEventoService.list({
    estado,
    page,
    page_size: 20,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Eventos</h1>
          <p className="text-sm text-muted-foreground">
            Gestiona borradores, eventos publicados, cancelaciones y coberturas.
          </p>
        </div>

        <Link
          href="/admin/eventos/nuevo"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80"
        >
          Nuevo borrador
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/admin/eventos"
          className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
            !estado
              ? "border-primary bg-primary text-primary-foreground"
              : "bg-background hover:bg-muted"
          }`}
        >
          Todos
        </Link>
        {EVENTO_ESTADOS.map((item) => (
          <Link
            key={item}
            href={`/admin/eventos?estado=${item}`}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
              estado === item
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background hover:bg-muted"
            }`}
          >
            {item}
          </Link>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          {result.items.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No se encontraron eventos para este filtro.
            </div>
          ) : (
            <div className="divide-y">
              {result.items.map(
                ({ evento, ubicacion, tiene_en_vivo, coberturas_count }) => (
                  <div
                    key={evento.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/eventos/${evento.id}`}
                          className="font-medium hover:underline"
                        >
                          {evento.titulo}
                        </Link>
                        <Badge variant={ESTADO_BADGE_VARIANT[evento.estado]}>
                          {evento.estado}
                        </Badge>
                        <Badge variant="outline">{evento.tipo}</Badge>
                        {tiene_en_vivo ? (
                          <Badge variant="success">EN VIVO</Badge>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>{formatLimaDate(evento.fecha_inicio)}</span>
                        <span>
                          {ubicacion
                            ? `${ubicacion.distrito.nombre}, ${ubicacion.provincia.nombre}, ${ubicacion.departamento.nombre}`
                            : "Ubicación pendiente"}
                        </span>
                        <span>Coberturas: {coberturas_count}</span>
                      </div>
                    </div>

                    <Link
                      href={`/admin/eventos/${evento.id}`}
                      className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      Editar
                    </Link>
                  </div>
                ),
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {result.total_pages > 1 ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Página {result.page} de {result.total_pages} ({result.total}{" "}
            eventos)
          </span>
          <div className="flex gap-2">
            {result.page > 1 ? (
              <Link
                href={`/admin/eventos?${new URLSearchParams({
                  ...(estado ? { estado } : {}),
                  page: String(result.page - 1),
                }).toString()}`}
                className="rounded-md border px-3 py-1 hover:bg-muted"
              >
                Anterior
              </Link>
            ) : null}
            {result.page < result.total_pages ? (
              <Link
                href={`/admin/eventos?${new URLSearchParams({
                  ...(estado ? { estado } : {}),
                  page: String(result.page + 1),
                }).toString()}`}
                className="rounded-md border px-3 py-1 hover:bg-muted"
              >
                Siguiente
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
