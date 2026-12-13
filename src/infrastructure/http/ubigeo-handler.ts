import type { UbigeoQueryService } from "@/application/services/ubigeo-query-service";

export async function handleUbigeoGet(
  request: Request,
  ubigeoService: UbigeoQueryService,
): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const distrito = searchParams.get("distrito");
  const provincia = searchParams.get("provincia");
  const departamento = searchParams.get("departamento");

  if (distrito !== null) {
    const ubicacion = await ubigeoService.getLocation(distrito);
    if (!ubicacion) {
      return Response.json(
        { error: "UBIGEO district not found." },
        { status: 404 },
      );
    }
    return Response.json({ ubicacion });
  }

  if (provincia !== null) {
    const distritos = await ubigeoService.listDistritos(provincia);
    return Response.json({ distritos });
  }

  if (departamento !== null) {
    const provincias = await ubigeoService.listProvincias(departamento);
    return Response.json({ provincias });
  }

  const departamentos = await ubigeoService.listDepartamentos();
  return Response.json({ departamentos });
}
