import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { type AuthConfig, seedAdminUser } from "@/infrastructure/auth";
import { createAppContainer } from "@/infrastructure/container";
import {
  ubigeoDepartamentos,
  ubigeoDistritos,
  ubigeoProvincias,
} from "@/infrastructure/db/schema";
import { createTestDb, type TestDbHandle } from "@/infrastructure/db/test-db";
import { proxy } from "@/proxy";
import {
  executeAssignCobertura,
  executeCreateEventoDraft,
  executeCreateProductora,
  executeDeleteEvento,
  executeDeleteProductora,
  executeProtectedAdminRead,
  executeTransitionEventoEstado,
  executeUnassignCobertura,
  executeUpdateEvento,
  executeUpdateProductora,
  formatLimaDateTimeInput,
  parseLimaDateTimeInput,
} from "./admin-action-executor";
import { handleUbigeoGet } from "./ubigeo-handler";

const TEST_ADMIN_EMAIL = "admin@danzapedia.pe";
const TEST_ADMIN_PASSWORD = "SuperSecurePassword123!";
const TEST_AUTH_CONFIG: AuthConfig = {
  secret: "test-secret-key-at-least-32-characters-long-for-better-auth",
  baseURL: "http://localhost:3000",
  adminEmail: TEST_ADMIN_EMAIL,
  enableNextCookiesPlugin: false,
};

let handle: TestDbHandle | null = null;

async function setupEnv() {
  handle = await createTestDb();
  await handle.db.insert(ubigeoDepartamentos).values([
    { codigo: "15", nombre: "Lima" },
    { codigo: "08", nombre: "Cusco" },
  ]);
  await handle.db.insert(ubigeoProvincias).values([
    { codigo: "1501", departamento_codigo: "15", nombre: "Lima" },
    { codigo: "0801", departamento_codigo: "08", nombre: "Cusco" },
  ]);
  await handle.db.insert(ubigeoDistritos).values([
    {
      codigo: "150101",
      provincia_codigo: "1501",
      departamento_codigo: "15",
      nombre: "Lima",
    },
    {
      codigo: "080101",
      provincia_codigo: "0801",
      departamento_codigo: "08",
      nombre: "Cusco",
    },
  ]);

  await seedAdminUser(handle.db, {
    email: TEST_ADMIN_EMAIL,
    password: TEST_ADMIN_PASSWORD,
    name: "Admin",
  });

  const container = createAppContainer(handle.db, TEST_AUTH_CONFIG);
  const { auth } = container.getAuth();
  const loginRes = await auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: TEST_ADMIN_EMAIL,
        password: TEST_ADMIN_PASSWORD,
      }),
    }),
  );
  const rawCookie = loginRes.headers.get("set-cookie") ?? "";
  const sessionCookie = rawCookie
    .split(",")
    .map((part) => part.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");

  return {
    container,
    adminHeaders: new Headers({ cookie: sessionCookie }),
  };
}

afterEach(async () => {
  if (handle) {
    await handle.close();
    handle = null;
  }
});

describe("T3 — HTTP boundary, proxy, UBIGEO API, and protected admin actions", () => {
  it("serves cascading UBIGEO responses via handleUbigeoGet", async () => {
    const { container } = await setupEnv();

    const depsRes = await handleUbigeoGet(
      new Request("http://localhost:3000/api/ubigeo"),
      container.ubigeoQueryService,
    );
    expect(depsRes.status).toBe(200);
    const depsJson = await depsRes.json();
    expect(depsJson.departamentos).toHaveLength(2);

    const provsRes = await handleUbigeoGet(
      new Request("http://localhost:3000/api/ubigeo?departamento=15"),
      container.ubigeoQueryService,
    );
    const provsJson = await provsRes.json();
    expect(provsJson.provincias).toEqual([
      { codigo: "1501", departamento_codigo: "15", nombre: "Lima" },
    ]);

    const distsRes = await handleUbigeoGet(
      new Request("http://localhost:3000/api/ubigeo?provincia=1501"),
      container.ubigeoQueryService,
    );
    const distsJson = await distsRes.json();
    expect(distsJson.distritos).toHaveLength(1);
    expect(distsJson.distritos[0]?.codigo).toBe("150101");
  });

  it("redirects unauthenticated /admin requests in proxy.ts while allowing /admin/login", () => {
    const unauthAdminReq = new NextRequest("http://localhost:3000/admin/eventos");
    const redirectRes = proxy(unauthAdminReq);
    expect(redirectRes.status).toBe(307);
    expect(redirectRes.headers.get("location")).toContain(
      "/admin/login?next=%2Fadmin%2Feventos",
    );

    const loginReq = new NextRequest("http://localhost:3000/admin/login");
    const loginRes = proxy(loginReq);
    expect(loginRes.status).toBe(200);
  });

  it("rejects all admin mutations without a valid session and executes them with admin session", async () => {
    const { container, adminHeaders } = await setupEnv();
    const emptyHeaders = new Headers();

    // Unauthenticated and forged-cookie requests are rejected BEFORE input validation across all 9 admin executors
    const forgedHeaders = new Headers({
      cookie: "better-auth.session_token=forged-invalid-token",
    });

    for (const headersToTest of [emptyHeaders, forgedHeaders]) {
      const calls = await Promise.all([
        executeCreateEventoDraft(container, headersToTest, {
          titulo: "No Auth",
          tipo: "CONCURSO",
        }),
        executeUpdateEvento(container, headersToTest, "bad-id", {
          titulo: "No Auth",
          tipo: "CONCURSO",
        }),
        executeTransitionEventoEstado(
          container,
          headersToTest,
          "bad-id",
          "INVALID_ESTADO_VALUE",
        ),
        executeDeleteEvento(container, headersToTest, "bad-id"),
        executeCreateProductora(container, headersToTest, {
          nombre: "No Auth Prod",
        }),
        executeUpdateProductora(container, headersToTest, "bad-id", {
          nombre: "No Auth Prod",
        }),
        executeDeleteProductora(container, headersToTest, "bad-id"),
        executeAssignCobertura(container, headersToTest, {
          evento_id: "bad-id",
          productora_id: "bad-id",
          plataforma: "INVALID_PLATAFORMA",
          tipo_cobertura: "INVALID_TIPO",
          url: "not-a-url",
        }),
        executeUnassignCobertura(container, headersToTest, "bad-id", "bad-id"),
      ]);

      for (const result of calls) {
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.errorCode).toBe("UNAUTHORIZED");
        }
      }

      let loaderInvoked = false;
      const unauthRead = await executeProtectedAdminRead(
        container,
        headersToTest,
        async () => {
          loaderInvoked = true;
          return container.adminEventoService.list();
        },
      );
      expect(unauthRead.ok).toBe(false);
      expect(loaderInvoked).toBe(false);
    }

    // Non-UUID id returns null cleanly rather than throwing PostgreSQL 22P02
    expect(await container.adminEventoService.getById("not-a-uuid")).toBeNull();

    // Authenticated admin still receives domain/enum validation errors for invalid enums
    const invalidEstadoAuthed = await executeTransitionEventoEstado(
      container,
      adminHeaders,
      "00000000-0000-0000-0000-000000000000",
      "INVALID_ESTADO_VALUE",
    );
    expect(invalidEstadoAuthed.ok).toBe(false);
    if (!invalidEstadoAuthed.ok) {
      expect(invalidEstadoAuthed.errorCode).toBe("INVALID_ESTADO");
    }

    const invalidPlataformaAuthed = await executeAssignCobertura(
      container,
      adminHeaders,
      {
        evento_id: "00000000-0000-0000-0000-000000000000",
        productora_id: "00000000-0000-0000-0000-000000000000",
        plataforma: "INVALID_PLATAFORMA",
        tipo_cobertura: "EN_VIVO",
        url: "https://youtube.com/live/test",
      },
    );
    expect(invalidPlataformaAuthed.ok).toBe(false);
    if (!invalidPlataformaAuthed.ok) {
      expect(invalidPlataformaAuthed.errorCode).toBe("INVALID_PLATAFORMA");
    }

    // Authenticated admin can create, update, publish, attach/detach coverage, and delete
    const createdEvent = await executeCreateEventoDraft(container, adminHeaders, {
      titulo: "Concurso de Huaylarsh 2026",
      tipo: "CONCURSO",
    });
    expect(createdEvent.ok).toBe(true);
    if (!createdEvent.ok) return;

    const limaStart = parseLimaDateTimeInput("2026-10-18T10:30");
    expect(limaStart).toBeInstanceOf(Date);
    expect((limaStart as Date).toISOString()).toBe("2026-10-18T15:30:00.000Z");
    expect(formatLimaDateTimeInput(limaStart as Date)).toBe("2026-10-18T10:30");

    const updated = await executeUpdateEvento(
      container,
      adminHeaders,
      createdEvent.data.id,
      {
        titulo: "Concurso de Huaylarsh 2026",
        tipo: "CONCURSO",
        fecha_inicio_local: "2026-10-18T10:30",
        fecha_fin_local: "2026-10-18T20:00",
        ubigeo_codigo: "150101",
        lugar: "Coliseo Amauta",
        maps_url: "https://maps.app.goo.gl/amauta2026",
      },
    );
    expect(updated.ok).toBe(true);

    const published = await executeTransitionEventoEstado(
      container,
      adminHeaders,
      createdEvent.data.id,
      "PUBLICADO",
    );
    expect(published.ok).toBe(true);
    if (published.ok) {
      expect(published.data.estado).toBe("PUBLICADO");
    }

    const createdProd = await executeCreateProductora(container, adminHeaders, {
      nombre: "Danza Peru Live",
      youtube_url: "https://youtube.com/@danzaperulive",
    });
    expect(createdProd.ok).toBe(true);
    if (!createdProd.ok) return;

    const assigned = await executeAssignCobertura(container, adminHeaders, {
      evento_id: createdEvent.data.id,
      productora_id: createdProd.data.id,
      plataforma: "YOUTUBE",
      tipo_cobertura: "EN_VIVO",
      url: "https://youtube.com/live/huaylarsh2026",
    });
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;
    expect(assigned.data.tiene_en_vivo).toBe(true);

    const unassigned = await executeUnassignCobertura(
      container,
      adminHeaders,
      createdEvent.data.id,
      assigned.data.cobertura.id,
    );
    expect(unassigned.ok).toBe(true);
    if (unassigned.ok) {
      expect(unassigned.data.tiene_en_vivo).toBe(false);
    }

    const delProd = await executeDeleteProductora(
      container,
      adminHeaders,
      createdProd.data.id,
    );
    expect(delProd.ok).toBe(true);

    const delEv = await executeDeleteEvento(
      container,
      adminHeaders,
      createdEvent.data.id,
    );
    expect(delEv.ok).toBe(true);
  });
});
