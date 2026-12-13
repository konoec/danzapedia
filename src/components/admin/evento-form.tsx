"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  createEventoDraftAction,
  deleteEventoAction,
  transitionEventoEstadoAction,
  updateEventoAction,
} from "@/app/admin/actions";
import type { UbigeoLocation } from "@/application/ports/ubigeo-repository";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type {
  Evento,
  EventoEstado,
  UbigeoDepartamento,
  UbigeoDistrito,
  UbigeoProvincia,
} from "@/domain";
import { MediaUrlField } from "./media-url-field";
import { UbigeoCascadeSelect } from "./ubigeo-cascade-select";

interface EventoFormProps {
  mode: "create" | "edit";
  evento?: Evento;
  initialFechaInicioLocal?: string;
  initialFechaFinLocal?: string;
  departamentos: UbigeoDepartamento[];
  initialLocation: UbigeoLocation | null;
  initialProvincias: UbigeoProvincia[];
  initialDistritos: UbigeoDistrito[];
  r2UploadEnabled: boolean;
}

const ESTADO_BADGE_VARIANT: Record<
  EventoEstado,
  "warning" | "success" | "destructive"
> = {
  BORRADOR: "warning",
  PUBLICADO: "success",
  CANCELADO: "destructive",
};

export function EventoForm({
  mode,
  evento,
  initialFechaInicioLocal = "",
  initialFechaFinLocal = "",
  departamentos,
  initialLocation,
  initialProvincias,
  initialDistritos,
  r2UploadEnabled,
}: EventoFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    setStatusMessage(null);
    setErrorMessage(null);
    setFieldErrors({});

    startTransition(async () => {
      const result =
        mode === "create"
          ? await createEventoDraftAction(formData)
          : await updateEventoAction(evento!.id, formData);

      if (!result.ok) {
        setErrorMessage(result.message);
        setFieldErrors(result.fieldErrors);
        return;
      }

      if (mode === "create") {
        router.push(`/admin/eventos/${result.data.id}`);
        router.refresh();
        return;
      }

      setStatusMessage("Cambios guardados correctamente.");
      router.refresh();
    });
  }

  function handleTransition(targetEstado: EventoEstado) {
    if (!evento) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setFieldErrors({});

    startTransition(async () => {
      const result = await transitionEventoEstadoAction(
        evento.id,
        targetEstado,
      );
      if (!result.ok) {
        setErrorMessage(result.message);
        setFieldErrors(result.fieldErrors);
        return;
      }
      setStatusMessage(`Estado actualizado a ${result.data.estado}.`);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!evento) return;
    if (
      !window.confirm(
        "¿Seguro que deseas eliminar este evento? También se eliminarán sus coberturas asociadas.",
      )
    ) {
      return;
    }

    setStatusMessage(null);
    setErrorMessage(null);
    startTransition(async () => {
      const result = await deleteEventoAction(evento.id);
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      router.push("/admin/eventos");
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle>
            {mode === "create" ? "Nuevo borrador de evento" : evento?.titulo}
          </CardTitle>
          <CardDescription>
            {mode === "create"
              ? "Puedes guardar un borrador parcial y completarlo antes de publicar."
              : "Completa título, fecha de inicio, UBIGEO, lugar y Google Maps antes de publicar."}
          </CardDescription>
        </div>

        {evento ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={ESTADO_BADGE_VARIANT[evento.estado]}>
              {evento.estado}
            </Badge>
            {evento.estado !== "PUBLICADO" ? (
              <Button
                type="button"
                size="sm"
                disabled={isPending}
                onClick={() => handleTransition("PUBLICADO")}
              >
                Publicar
              </Button>
            ) : null}
            {evento.estado !== "CANCELADO" ? (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={isPending}
                onClick={() => handleTransition("CANCELADO")}
              >
                Marcar cancelado
              </Button>
            ) : null}
            {evento.estado !== "BORRADOR" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => handleTransition("BORRADOR")}
              >
                Volver a borrador
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardHeader>

      <CardContent>
        {errorMessage ? (
          <div
            role="alert"
            className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {errorMessage}
          </div>
        ) : null}

        {statusMessage ? (
          <div
            role="status"
            className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
          >
            {statusMessage}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="titulo">Título *</Label>
              <Input
                id="titulo"
                name="titulo"
                required
                defaultValue={evento?.titulo ?? ""}
                placeholder="Ej. Gran Concurso Nacional de Marinera"
              />
              {fieldErrors.titulo ? (
                <p className="text-xs text-red-600">{fieldErrors.titulo}</p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tipo">Tipo *</Label>
                <Select
                  id="tipo"
                  name="tipo"
                  defaultValue={evento?.tipo ?? "CONCURSO"}
                >
                  <option value="CONCURSO">Concurso</option>
                  <option value="FESTIVAL">Festival</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="slug">Slug (opcional)</Label>
                <Input
                  id="slug"
                  name="slug"
                  defaultValue={evento?.slug ?? ""}
                  placeholder="auto-generado-del-titulo"
                />
                {fieldErrors.slug ? (
                  <p className="text-xs text-red-600">{fieldErrors.slug}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fecha_inicio">
                Fecha y hora de inicio (hora Perú UTC-5)
              </Label>
              <Input
                id="fecha_inicio"
                name="fecha_inicio"
                type="datetime-local"
                defaultValue={initialFechaInicioLocal}
              />
              {fieldErrors.fecha_inicio ? (
                <p className="text-xs text-red-600">
                  {fieldErrors.fecha_inicio}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fecha_fin">
                Fecha y hora de fin (opcional, UTC-5)
              </Label>
              <Input
                id="fecha_fin"
                name="fecha_fin"
                type="datetime-local"
                defaultValue={initialFechaFinLocal}
              />
              {fieldErrors.fecha_fin ? (
                <p className="text-xs text-red-600">{fieldErrors.fecha_fin}</p>
              ) : null}
            </div>
          </div>

          <UbigeoCascadeSelect
            departamentos={departamentos}
            initialLocation={initialLocation}
            initialProvincias={initialProvincias}
            initialDistritos={initialDistritos}
            error={fieldErrors.ubigeo_codigo}
          />

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lugar">Lugar / Recinto</Label>
              <Input
                id="lugar"
                name="lugar"
                defaultValue={evento?.lugar ?? ""}
                placeholder="Ej. Coliseo Eduardo Dibós"
              />
              {fieldErrors.lugar ? (
                <p className="text-xs text-red-600">{fieldErrors.lugar}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="maps_url">URL de Google Maps</Label>
              <Input
                id="maps_url"
                name="maps_url"
                type="url"
                defaultValue={evento?.maps_url ?? ""}
                placeholder="https://maps.app.goo.gl/..."
              />
              {fieldErrors.maps_url ? (
                <p className="text-xs text-red-600">{fieldErrors.maps_url}</p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="organizador">Organizador</Label>
              <Input
                id="organizador"
                name="organizador"
                defaultValue={evento?.organizador ?? ""}
                placeholder="Asociación o agrupación organizadora"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="modalidad_ingreso">Modalidad de ingreso</Label>
              <Input
                id="modalidad_ingreso"
                name="modalidad_ingreso"
                defaultValue={evento?.modalidad_ingreso ?? ""}
                placeholder="Ej. Ingreso libre / Entradas en puerta"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bases_url">URL de bases (opcional)</Label>
              <Input
                id="bases_url"
                name="bases_url"
                type="url"
                defaultValue={evento?.bases_url ?? ""}
                placeholder="https://..."
              />
              {fieldErrors.bases_url ? (
                <p className="text-xs text-red-600">{fieldErrors.bases_url}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contacto_url">URL de contacto (opcional)</Label>
              <Input
                id="contacto_url"
                name="contacto_url"
                type="url"
                defaultValue={evento?.contacto_url ?? ""}
                placeholder="https://wa.me/... o red social"
              />
              {fieldErrors.contacto_url ? (
                <p className="text-xs text-red-600">
                  {fieldErrors.contacto_url}
                </p>
              ) : null}
            </div>
          </div>

          <MediaUrlField
            id="afiche_url"
            name="afiche_url"
            label="Afiche del evento (opcional)"
            folder="afiches"
            defaultValue={evento?.afiche_url}
            r2UploadEnabled={r2UploadEnabled}
            error={fieldErrors.afiche_url}
          />

          <div className="space-y-1.5">
            <Label htmlFor="descripcion">Descripción</Label>
            <Textarea
              id="descripcion"
              name="descripcion"
              defaultValue={evento?.descripcion ?? ""}
              placeholder="Detalles, categorías participantes, cronograma..."
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Guardando..."
                : mode === "create"
                  ? "Guardar borrador"
                  : "Guardar cambios"}
            </Button>

            {evento ? (
              <Button
                type="button"
                variant="destructive"
                disabled={isPending}
                onClick={handleDelete}
              >
                Eliminar evento
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
