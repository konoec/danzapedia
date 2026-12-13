import type {
  UbigeoCatalog,
  UbigeoDepartamento,
  UbigeoDistrito,
  UbigeoProvincia,
} from "@/domain";

export interface UbigeoLocation {
  departamento: UbigeoDepartamento;
  provincia: UbigeoProvincia;
  distrito: UbigeoDistrito;
}

export interface UbigeoRepository {
  listDepartamentos(): Promise<UbigeoDepartamento[]>;
  listProvinciasByDepartamento(
    departamentoCodigo: string,
  ): Promise<UbigeoProvincia[]>;
  listDistritosByProvincia(provinciaCodigo: string): Promise<UbigeoDistrito[]>;
  findDistritoWithHierarchy(codigo: string): Promise<UbigeoLocation | null>;
  loadDomainCatalog(): Promise<UbigeoCatalog>;
}
