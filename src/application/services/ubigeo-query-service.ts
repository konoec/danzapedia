import type {
  UbigeoLocation,
  UbigeoRepository,
} from "@/application/ports/ubigeo-repository";
import type {
  UbigeoDepartamento,
  UbigeoDistrito,
  UbigeoProvincia,
} from "@/domain";

export class UbigeoQueryService {
  constructor(private readonly ubigeoRepo: UbigeoRepository) {}

  async listDepartamentos(): Promise<UbigeoDepartamento[]> {
    return this.ubigeoRepo.listDepartamentos();
  }

  async listProvincias(departamentoCodigo: string): Promise<UbigeoProvincia[]> {
    const code = departamentoCodigo.trim();
    if (!/^[0-9]{2}$/.test(code)) {
      return [];
    }
    return this.ubigeoRepo.listProvinciasByDepartamento(code);
  }

  async listDistritos(provinciaCodigo: string): Promise<UbigeoDistrito[]> {
    const code = provinciaCodigo.trim();
    if (!/^[0-9]{4}$/.test(code)) {
      return [];
    }
    return this.ubigeoRepo.listDistritosByProvincia(code);
  }

  async getLocation(distritoCodigo: string): Promise<UbigeoLocation | null> {
    const code = distritoCodigo.trim();
    if (!/^[0-9]{6}$/.test(code)) {
      return null;
    }
    return this.ubigeoRepo.findDistritoWithHierarchy(code);
  }
}
