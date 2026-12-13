import { getAppContainer } from "@/infrastructure/container";
import { handleUbigeoGet } from "@/infrastructure/http/ubigeo-handler";

export async function GET(request: Request): Promise<Response> {
  const { ubigeoQueryService } = getAppContainer();
  return handleUbigeoGet(request, ubigeoQueryService);
}
