"use client";

import { useState } from "react";
import type { UbigeoLocation } from "@/application/ports/ubigeo-repository";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type {
  UbigeoDepartamento,
  UbigeoDistrito,
  UbigeoProvincia,
} from "@/domain";

interface UbigeoCascadeSelectProps {
  departamentos: UbigeoDepartamento[];
  initialLocation: UbigeoLocation | null;
  initialProvincias: UbigeoProvincia[];
  initialDistritos: UbigeoDistrito[];
  error?: string;
}

export function UbigeoCascadeSelect({
  departamentos,
  initialLocation,
  initialProvincias,
  initialDistritos,
  error,
}: UbigeoCascadeSelectProps) {
  const [selectedDepartamento, setSelectedDepartamento] = useState(
    initialLocation?.departamento.codigo ?? "",
  );
  const [selectedProvincia, setSelectedProvincia] = useState(
    initialLocation?.provincia.codigo ?? "",
  );
  const [selectedDistrito, setSelectedDistrito] = useState(
    initialLocation?.distrito.codigo ?? "",
  );
  const [provincias, setProvincias] =
    useState<UbigeoProvincia[]>(initialProvincias);
  const [distritos, setDistritos] =
    useState<UbigeoDistrito[]>(initialDistritos);
  const [loadingProvincias, setLoadingProvincias] = useState(false);
  const [loadingDistritos, setLoadingDistritos] = useState(false);

  async function handleDepartamentoChange(codigo: string) {
    setSelectedDepartamento(codigo);
    setSelectedProvincia("");
    setSelectedDistrito("");
    setProvincias([]);
    setDistritos([]);

    if (!codigo) {
      return;
    }

    setLoadingProvincias(true);
    try {
      const response = await fetch(
        `/api/ubigeo?departamento=${encodeURIComponent(codigo)}`,
      );
      if (response.ok) {
        const data = (await response.json()) as {
          provincias: UbigeoProvincia[];
        };
        setProvincias(data.provincias ?? []);
      }
    } finally {
      setLoadingProvincias(false);
    }
  }

  async function handleProvinciaChange(codigo: string) {
    setSelectedProvincia(codigo);
    setSelectedDistrito("");
    setDistritos([]);

    if (!codigo) {
      return;
    }

    setLoadingDistritos(true);
    try {
      const response = await fetch(
        `/api/ubigeo?provincia=${encodeURIComponent(codigo)}`,
      );
      if (response.ok) {
        const data = (await response.json()) as {
          distritos: UbigeoDistrito[];
        };
        setDistritos(data.distritos ?? []);
      }
    } finally {
      setLoadingDistritos(false);
    }
  }

  return (
    <div className="space-y-2">
      <input type="hidden" name="ubigeo_codigo" value={selectedDistrito} />

      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="ubigeo-departamento">Departamento</Label>
          <Select
            id="ubigeo-departamento"
            value={selectedDepartamento}
            onChange={(e) => void handleDepartamentoChange(e.target.value)}
          >
            <option value="">Selecciona departamento</option>
            {departamentos.map((dep) => (
              <option key={dep.codigo} value={dep.codigo}>
                {dep.nombre} ({dep.codigo})
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ubigeo-provincia">Provincia</Label>
          <Select
            id="ubigeo-provincia"
            value={selectedProvincia}
            disabled={!selectedDepartamento || loadingProvincias}
            onChange={(e) => void handleProvinciaChange(e.target.value)}
          >
            <option value="">
              {loadingProvincias
                ? "Cargando provincias..."
                : "Selecciona provincia"}
            </option>
            {provincias.map((prov) => (
              <option key={prov.codigo} value={prov.codigo}>
                {prov.nombre} ({prov.codigo})
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ubigeo-distrito">Distrito (UBIGEO INEI)</Label>
          <Select
            id="ubigeo-distrito"
            value={selectedDistrito}
            disabled={!selectedProvincia || loadingDistritos}
            onChange={(e) => setSelectedDistrito(e.target.value)}
          >
            <option value="">
              {loadingDistritos
                ? "Cargando distritos..."
                : "Selecciona distrito"}
            </option>
            {distritos.map((dist) => (
              <option key={dist.codigo} value={dist.codigo}>
                {dist.nombre} ({dist.codigo})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {selectedDistrito ? (
        <p className="text-xs text-muted-foreground">
          UBIGEO seleccionado: <code>{selectedDistrito}</code>
        </p>
      ) : null}

      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
