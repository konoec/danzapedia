"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  createProductoraAction,
  deleteProductoraAction,
  updateProductoraAction,
} from "@/app/admin/actions";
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
import type { Productora } from "@/domain";
import { MediaUrlField } from "./media-url-field";

interface ProductorasManagerProps {
  productoras: Productora[];
  r2UploadEnabled: boolean;
}

export function ProductorasManager({
  productoras,
  r2UploadEnabled,
}: ProductorasManagerProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<Productora | null>(null);
  const [formResetKey, setFormResetKey] = useState(0);
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setErrorMessage(null);
    setStatusMessage(null);

    startTransition(async () => {
      const result = editing
        ? await updateProductoraAction(editing.id, formData)
        : await createProductoraAction(formData);

      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }

      setStatusMessage(
        editing
          ? "Productora actualizada correctamente."
          : "Productora creada correctamente.",
      );
      setEditing(null);
      setFormResetKey((prev) => prev + 1);
      form.reset();
      router.refresh();
    });
  }

  function handleDelete(productora: Productora) {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar la productora "${productora.nombre}"?`,
      )
    ) {
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    startTransition(async () => {
      const result = await deleteProductoraAction(productora.id);
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      if (editing?.id === productora.id) {
        setEditing(null);
      }
      setStatusMessage("Productora eliminada.");
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <Card>
        <CardHeader>
          <CardTitle>
            {editing ? `Editar: ${editing.nombre}` : "Nueva productora"}
          </CardTitle>
          <CardDescription>
            Catálogo reutilizable de canales y productoras audiovisuales.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {errorMessage ? (
            <p
              role="alert"
              className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {errorMessage}
            </p>
          ) : null}

          {statusMessage ? (
            <p
              role="status"
              className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
            >
              {statusMessage}
            </p>
          ) : null}

          <form
            key={editing ? editing.id : `new-productora-${formResetKey}`}
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="prod-nombre">Nombre *</Label>
              <Input
                id="prod-nombre"
                name="nombre"
                required
                defaultValue={editing?.nombre ?? ""}
                placeholder="Ej. Folklore Perú TV"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-slug">Slug (opcional)</Label>
              <Input
                id="prod-slug"
                name="slug"
                defaultValue={editing?.slug ?? ""}
                placeholder="folklore-peru-tv"
              />
            </div>

            <MediaUrlField
              id="prod-logo"
              name="logo_url"
              label="Logo (opcional)"
              folder="logos"
              defaultValue={editing?.logo_url}
              r2UploadEnabled={r2UploadEnabled}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prod-youtube">YouTube</Label>
                <Input
                  id="prod-youtube"
                  name="youtube_url"
                  type="url"
                  defaultValue={editing?.youtube_url ?? ""}
                  placeholder="https://youtube.com/@..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-tiktok">TikTok</Label>
                <Input
                  id="prod-tiktok"
                  name="tiktok_url"
                  type="url"
                  defaultValue={editing?.tiktok_url ?? ""}
                  placeholder="https://tiktok.com/@..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-facebook">Facebook</Label>
                <Input
                  id="prod-facebook"
                  name="facebook_url"
                  type="url"
                  defaultValue={editing?.facebook_url ?? ""}
                  placeholder="https://facebook.com/..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-instagram">Instagram</Label>
                <Input
                  id="prod-instagram"
                  name="instagram_url"
                  type="url"
                  defaultValue={editing?.instagram_url ?? ""}
                  placeholder="https://instagram.com/..."
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? "Guardando..."
                  : editing
                    ? "Actualizar productora"
                    : "Crear productora"}
              </Button>
              {editing ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(null)}
                >
                  Cancelar edición
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Productoras registradas ({productoras.length})</CardTitle>
          <CardDescription>
            No se pueden eliminar productoras que tengan coberturas asignadas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {productoras.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aún no hay productoras registradas.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {productoras.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="font-medium">{p.nombre}</div>
                    <div className="text-xs text-muted-foreground">
                      <code>/{p.slug}</code>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => setEditing(p)}
                    >
                      Editar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={isPending}
                      onClick={() => handleDelete(p)}
                    >
                      Eliminar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
