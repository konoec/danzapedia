"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  assignCoberturaAction,
  unassignCoberturaAction,
} from "@/app/admin/actions";
import type { CoberturaWithProductora } from "@/application/ports/cobertura-repository";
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
import {
  PLATAFORMAS_COBERTURA,
  type Productora,
  TIPOS_COBERTURA,
} from "@/domain";

interface CoberturasManagerProps {
  eventoId: string;
  coberturas: CoberturaWithProductora[];
  productoras: Productora[];
  tieneEnVivo: boolean;
}

export function CoberturasManager({
  eventoId,
  coberturas,
  productoras,
  tieneEnVivo,
}: CoberturasManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function handleAssign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setErrorMessage(null);
    setSuccessMessage(null);

    startTransition(async () => {
      const result = await assignCoberturaAction(eventoId, formData);
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      form.reset();
      setSuccessMessage("Cobertura asignada correctamente.");
      router.refresh();
    });
  }

  function handleUnassign(coberturaId: string) {
    setErrorMessage(null);
    setSuccessMessage(null);
    startTransition(async () => {
      const result = await unassignCoberturaAction(eventoId, coberturaId);
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      setSuccessMessage("Cobertura eliminada.");
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <CardTitle>Coberturas audiovisuales</CardTitle>
          <CardDescription>
            Asigna productoras y enlaces de transmisión en vivo o resúmenes.
          </CardDescription>
        </div>
        <Badge variant={tieneEnVivo ? "success" : "secondary"}>
          {tieneEnVivo ? "Con transmisión EN VIVO" : "Sin transmisión en vivo"}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-5">
        {errorMessage ? (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {errorMessage}
          </p>
        ) : null}

        {successMessage ? (
          <p
            role="status"
            className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
          >
            {successMessage}
          </p>
        ) : null}

        {coberturas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Este evento aún no tiene coberturas asignadas.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {coberturas.map(({ cobertura, productora }) => (
              <li
                key={cobertura.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{productora.nombre}</span>
                    <Badge
                      variant={
                        cobertura.tipo_cobertura === "EN_VIVO"
                          ? "success"
                          : "outline"
                      }
                    >
                      {cobertura.tipo_cobertura === "EN_VIVO"
                        ? "EN VIVO"
                        : "RESUMEN / VIDEOS"}
                    </Badge>
                    <Badge variant="secondary">{cobertura.plataforma}</Badge>
                  </div>
                  <a
                    href={cobertura.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  >
                    {cobertura.url}
                  </a>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={isPending}
                  onClick={() => handleUnassign(cobertura.id)}
                >
                  Quitar
                </Button>
              </li>
            ))}
          </ul>
        )}

        {productoras.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Primero crea al menos una productora en la sección Productoras para
            asignar coberturas.
          </p>
        ) : (
          <form
            onSubmit={handleAssign}
            className="grid gap-3 rounded-lg border bg-muted/30 p-4 md:grid-cols-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cobertura-productora">Productora *</Label>
              <Select
                id="cobertura-productora"
                name="productora_id"
                required
                defaultValue={productoras[0]?.id ?? ""}
              >
                {productoras.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cobertura-plataforma">Plataforma *</Label>
                <Select
                  id="cobertura-plataforma"
                  name="plataforma"
                  required
                  defaultValue="YOUTUBE"
                >
                  {PLATAFORMAS_COBERTURA.map((plat) => (
                    <option key={plat} value={plat}>
                      {plat}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cobertura-tipo">Tipo *</Label>
                <Select
                  id="cobertura-tipo"
                  name="tipo_cobertura"
                  required
                  defaultValue="EN_VIVO"
                >
                  {TIPOS_COBERTURA.map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {tipo === "EN_VIVO" ? "En vivo" : "Resumen / Videos"}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="cobertura-url">URL de cobertura *</Label>
              <Input
                id="cobertura-url"
                name="url"
                type="url"
                required
                placeholder="https://youtube.com/live/..."
              />
            </div>

            <div className="md:col-span-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? "Agregando..." : "Agregar cobertura"}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
