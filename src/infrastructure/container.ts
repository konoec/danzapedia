import type { MediaStorage } from "@/application/ports/media-storage";
import {
  AdminCoberturaService,
  AdminEventoService,
  AdminProductoraService,
  UbigeoQueryService,
} from "@/application/services";
import {
  type AppAuth,
  type AuthConfig,
  createAuth,
  resolveAuthConfigFromEnv,
} from "@/infrastructure/auth";
import {
  type AppDb,
  createDanzapediaPgDb,
  type PgDbHandle,
} from "@/infrastructure/db/client";
import type { DanzapediaDbSchema } from "@/infrastructure/db/schema";
import { createR2MediaStorageFromEnv } from "@/infrastructure/media/r2-media-storage";
import {
  DrizzleCoberturaRepository,
  DrizzleEventoRepository,
  DrizzleProductoraRepository,
  DrizzleUbigeoRepository,
} from "@/infrastructure/repositories";

export interface AppContainer {
  db: AppDb;
  ubigeoRepo: DrizzleUbigeoRepository;
  productoraRepo: DrizzleProductoraRepository;
  coberturaRepo: DrizzleCoberturaRepository;
  eventoRepo: DrizzleEventoRepository;
  ubigeoQueryService: UbigeoQueryService;
  adminEventoService: AdminEventoService;
  adminProductoraService: AdminProductoraService;
  adminCoberturaService: AdminCoberturaService;
  mediaStorage: MediaStorage;
  getAuth: () => { auth: AppAuth; adminEmail: string };
}

export function createAppContainer(
  db: AppDb,
  authConfig?: AuthConfig,
  mediaStorage: MediaStorage = createR2MediaStorageFromEnv(),
): AppContainer {
  const ubigeoRepo = new DrizzleUbigeoRepository(db);
  const productoraRepo = new DrizzleProductoraRepository(db);
  const coberturaRepo = new DrizzleCoberturaRepository(db);
  const eventoRepo = new DrizzleEventoRepository(db, ubigeoRepo);

  const ubigeoQueryService = new UbigeoQueryService(ubigeoRepo);
  const adminEventoService = new AdminEventoService(eventoRepo);
  const adminProductoraService = new AdminProductoraService(productoraRepo);
  const adminCoberturaService = new AdminCoberturaService(
    coberturaRepo,
    eventoRepo,
    productoraRepo,
  );

  let cachedAuth: { auth: AppAuth; adminEmail: string } | null = null;
  const getAuth = (): { auth: AppAuth; adminEmail: string } => {
    if (!cachedAuth) {
      const resolved = authConfig ?? resolveAuthConfigFromEnv();
      cachedAuth = {
        auth: createAuth(db, resolved),
        adminEmail: resolved.adminEmail,
      };
    }
    return cachedAuth;
  };

  return {
    db,
    ubigeoRepo,
    productoraRepo,
    coberturaRepo,
    eventoRepo,
    ubigeoQueryService,
    adminEventoService,
    adminProductoraService,
    adminCoberturaService,
    mediaStorage,
    getAuth,
  };
}

const globalForDanzapedia = globalThis as unknown as {
  __danzapediaPgHandle?: PgDbHandle<DanzapediaDbSchema>;
  __danzapediaContainer?: AppContainer;
};

export function getAppContainer(): AppContainer {
  if (!globalForDanzapedia.__danzapediaContainer) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is required.");
    }
    const handle = createDanzapediaPgDb(connectionString);
    globalForDanzapedia.__danzapediaPgHandle = handle;
    globalForDanzapedia.__danzapediaContainer = createAppContainer(handle.db);
  }
  return globalForDanzapedia.__danzapediaContainer;
}
