# Danzapedia MVP — Iteración 3: Better Auth Admin Único, Servicios Admin, Media R2 Opcional y Panel `/admin` (TDD)

- **Objective:** Implementar autenticación Better Auth para administrador único (sin registro público, migración SQL plana compatible con AWS Amplify Gen 3, guard de sesión en servidor y seed CLI idempotente), servicios/casos de uso admin + Server Actions/Route Handlers protegidos, puerto opcional de subida de imágenes con Cloudflare R2 (fallback a URL HTTPS directa) y panel privado `/admin` (Eventos con UBIGEO en cascada y transición de estados, Productoras y Coberturas), verificado con TDD en Vitest + PGlite. Vistas públicas diferidas a Iteración 4.
- **Branch:** `feat/iter-3-auth-admin-panel` (base: `e6cbfc3`) | **Delivery strategy:** `ask-on-risk` | **Forecast:** ~2,200 authored changed lines (excluding lockfile) | **Test runner:** `npx vitest run`

## Specs

- **S1 — Better Auth para administrador único, migración SQL plana (Amplify Gen 3), seed CLI y guard de sesión:**
  - Authorized scope: Instalar `better-auth`; agregar migración plana inmutable `migrations/20261213170000_better_auth.sql` y mapeo 1:1 en `src/infrastructure/db/schema.ts` con tablas en schema `public` (`auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications` vía `modelName` para evitar colisión con el schema reservado `auth` de Amplify Gen 3 y la palabra reservada `"user"` de PostgreSQL); configurar `createAuth(db, config)` compatible con `pg` y `PGlite` (`emailAndPassword: { enabled: true, disableSignUp: true }`, `nextCookies()` al final de `plugins`); implementar seed idempotente `npm run db:seed:admin` leyendo `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` de env vars; implementar guard `requireAdminSession()` que verifica sesión activa y coincidencia con `ADMIN_EMAIL`.
  - Verbatim requirements: `"Better Auth para administrador único (sin registro público, migración SQL plana compatible con AWS Amplify Gen 3, guard de sesión admin)"`, `"script CLI idempotente npm run db:seed:admin leyendo ADMIN_EMAIL, ADMIN_PASSWORD y ADMIN_NAME desde variables de entorno (.env.local en local / secretos en Amplify Gen 3), usando el hasher nativo de Better Auth y bloqueando cualquier cuenta adicional por ADMIN_EMAIL."`
  - Acceptance & checks: Tests RED→GREEN en Vitest + PGlite verificando migración limpia, seed idempotente (sin duplicar admin y bloqueando segunda cuenta), rechazo de sign-up público, login válido con emisión de cookie/sesión, rechazo de credenciales inválidas y rechazo en `requireAdminSession()` sin sesión o con correo no autorizado.
  - Assumptions: Un único administrador identificado por `ADMIN_EMAIL`; `BETTER_AUTH_SECRET` y `BETTER_AUTH_URL` configurables por env vars con fallback determinista solo en entorno de test.

- **S2 — Servicios de aplicación admin y contenedor de composición DI:**
  - Authorized scope: Implementar `AdminEventoService`, `AdminProductoraService`, `AdminCoberturaService` y `UbigeoQueryService` en `src/application/services/`, además de composición singleton `getAppContainer()` en `src/infrastructure/container.ts` (y `createAppContainer(db)` inyectable para tests PGlite). Extender `AdminEventosFilter` solo si se requiere búsqueda por texto sin romper el contrato existente.
  - Verbatim requirements: `"servicios/casos de uso + endpoints/Server Actions para el panel admin (CRUD de Eventos con transición de estado y UBIGEO en cascada, CRUD de Productoras y asignación de Coberturas)"`.
  - Acceptance & checks: Tests RED→GREEN en Vitest + PGlite cubriendo ciclo completo de Eventos (`BORRADOR` parcial → error al publicar incompleto → actualización → `PUBLICADO` → `CANCELADO` → `BORRADOR` → borrado), CRUD de Productoras (slug duplicado, error `PRODUCTORA_IN_USE`), alta/baja de Coberturas con detección de duplicado 4-clave y recálculo de `tiene_en_vivo`, y consultas UBIGEO en cascada.

- **S3 — Frontera HTTP/Next.js 16: `/api/auth/[...all]`, `/api/ubigeo`, `src/proxy.ts` y Server Actions protegidas:**
  - Authorized scope: Implementar Route Handler `src/app/api/auth/[...all]/route.ts`, endpoint de lectura en cascada `src/app/api/ubigeo/route.ts`, redirección optimista `src/proxy.ts` (convención Next.js 16) para `/admin/*` (excluyendo `/admin/login`), y Server Actions protegidas por `requireAdminSession()` para login/logout y CRUD de Eventos, Productoras y Coberturas.
  - Verbatim requirements: `"endpoints/Server Actions para el panel admin"`, `"guard de sesión admin"`.
  - Acceptance & checks: Tests RED→GREEN verificando que toda Server Action/endpoint admin rechaza requests sin sesión válida (`UNAUTHORIZED`), que con sesión admin opera sobre PGlite, y que `GET /api/ubigeo` resuelve departamentos, provincias por departamento y distritos por provincia.

- **S4 — Estrategia de carga de imágenes costo \$0 (Cloudflare R2 opcional + fallback a URL HTTPS):**
  - Authorized scope: Definir puerto `MediaStorage` en `src/application/ports/media-storage.ts`, implementar adaptador **Cloudflare R2** con presigned PUT URL firmada usando firma AWS SigV4 (sin dependencias pesadas innecesarias o con `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`), validación estricta de MIME (`image/jpeg`, `image/png`, `image/webp`) y tamaño máximo (5 MB), y endpoint protegido `POST /api/admin/uploads/presign`. Cuando faltan variables `R2_*`, `isConfigured()` devuelve `false` y el panel usa el campo de URL HTTPS directa sin bloquear al usuario.
  - Verbatim requirements: `"En realidad me gustaria no pagar mucho pipipi"`, `"Cloudflare R2 en capa gratuita + fallback a URL HTTPS"`, `"opcional por env vars (R2_*)"`, `"si go"`.
  - Acceptance & checks: Tests RED→GREEN verificando validación de MIME/tamaño, respuesta controlada `MEDIA_UPLOAD_NOT_CONFIGURED` (503) cuando faltan env vars `R2_*`, generación determinista de presigned PUT URL + `publicUrl` cuando `R2_*` está configurado, y rechazo `401` si no hay sesión admin.

- **S5 — Panel privado `/admin` (UI con Next.js 16 + shadcn/ui):**
  - Authorized scope: Implementar `/admin/login`, layout protegido `/admin/layout.tsx` (barra de navegación + botón cerrar sesión), dashboard/listado `/admin` → `/admin/eventos` (filtro por estado, badges de estado y `EN VIVO`), creación/edición `/admin/eventos/nuevo` y `/admin/eventos/[id]` (formulario completo, selector UBIGEO en cascada Departamento → Provincia → Distrito, botones de transición de estado con feedback de errores de dominio, gestor integrado de Coberturas, input de `afiche_url` + uploader R2 condicional), y gestión de `/admin/productoras` (listado, formulario crear/editar con `logo_url` + uploader R2 condicional y eliminación segura).
  - Verbatim requirements: `"panel /admin privado"`, `"CRUD de Eventos con transición de estado y UBIGEO en cascada, CRUD de Productoras y asignación de Coberturas"`.
  - Acceptance & checks: Tests de helpers/validación de formularios y parsers de FormData (zona horaria `America/Lima` UTC-5 para `datetime-local`), verificación de build SSR/RSC (`npm run build`), `typecheck` y `lint`.

- **S6 — Verificación integral e inspección independiente:**
  - Authorized scope: Ejecutar suite completa (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`) y verificación independiente por tratarse de cambios de alto riesgo (autenticación, seguridad/guards, esquema SQL y nuevas dependencias).
  - Acceptance & checks: Todos los tests pasan en verde, `typecheck`, `lint` y `next build` salen con código 0, y verificador independiente devuelve PASS en `S1–S6`.

## Tasks

- [x] **T1** (`S1`) | route: `inline` (auth core + SQL migration + seed CLI + tests PGlite) | risk: `item 1, item 2, item 5 (auth migration, single-admin security, better-auth dependency)` | status: `done` | commit: `ccdaf56` — Instalar `better-auth`, agregar migración SQL plana + schema Drizzle, factory `createAuth`, `requireAdminSession()` y seed CLI `db:seed:admin` con TDD en PGlite.
- [x] **T2** (`S2`) | route: `inline` (servicios de aplicación admin + contenedor DI) | risk: `none` | status: `done` | commit: `a31c87e` — Implementar `AdminEventoService`, `AdminProductoraService`, `AdminCoberturaService`, `UbigeoQueryService` y contenedor DI con TDD en PGlite.
- [x] **T3** (`S3`) | route: `inline` (Route Handlers, `src/proxy.ts` y Server Actions protegidas) | risk: `item 2 (auth boundaries on admin routes and Server Actions)` | status: `done` | commit: `557e50b` — Implementar `/api/auth/[...all]`, `/api/ubigeo`, `src/proxy.ts` y Server Actions protegidas con TDD.
- [x] **T4** (`S4`) | route: `inline` (puerto `MediaStorage`, adaptador R2 SigV4 opcional y endpoint presign) | risk: `item 2 (admin-gated presigned upload endpoint)` | status: `done` | commit: `0374879` — Implementar puerto `MediaStorage`, adaptador Cloudflare R2 opcional (presigned PUT URL) y `POST /api/admin/uploads/presign` con TDD.
- [x] **T5** (`S5`) | route: `inline` (UI `/admin` cohesiva en App Router + shadcn/ui) | risk: `item 2 (admin layout session gate)` | status: `done` | commit: `e2580e5` — Construir `/admin/login`, layout privado, CRUD de Eventos (UBIGEO en cascada, estados, Coberturas) y CRUD de Productoras + tests de parsers/formularios.
- [x] **T6** (`S1-S6`) | route: `inline` + `delegated verifier` (cubre risk items 1, 2, 5) | risk: `item 1, item 2, item 5` | status: `done` | commit: `1f0225d` — Ejecutar suite completa (`vitest`, `typecheck`, `lint`, `next build`) y verificación independiente.

## Log

- **L1 (2026-12-13):** Solicitud original del usuario para Iteración 3 (verbatim):
  > Retoma el proyecto **Danzapedia** en esta nueva sesión. Las Iteraciones 1 y 2 ya fueron mergeadas en `main`.
  >
  > Antes de proponer nada, revisa directamente las fuentes reales del proyecto:
  > 1. Consulta la memoria de **Engram** (`architecture/mvp-domain-and-stack`, `milestone/iter-1-bootstrap-domain`, `milestone/iter-2-db-drizzle-ubigeo` y el resumen de sesión reciente de `danzapedia`).
  > 2. Lee `odd/tasks/danzapedia-mvp-iter-2.md`, `package.json`, `migrations/20261213160000_initial_schema.sql`, `src/infrastructure/db/schema.ts` y los puertos/repositorios implementados en `src/application/ports/` y `src/infrastructure/repositories/`.
  >
  > Mantente estrictamente en **modo solo lectura** (no crees ni modifiques archivos todavía) y respóndeme con:
  > 1. Un resumen breve de lo que recuperaste de Engram y del estado actual en `main`.
  > 2. Tu propuesta concreta para la **Iteración 3** alineada con la arquitectura original: **Better Auth para administrador único** (sin registro público, migración SQL plana compatible con AWS Amplify Gen 3, guard de sesión admin), **servicios/casos de uso + endpoints/Server Actions** para el panel admin (CRUD de Eventos con transición de estado y UBIGEO en cascada, CRUD de Productoras y asignación de Coberturas) y **panel `/admin` privado** con tests TDD en Vitest + PGlite. *(Indicá también si conviene dejar las vistas públicas para la Iteración 4 o cómo partir el alcance de forma limpia).*
  > 3. El desglose de tareas TDD y cualquier decisión técnica que debamos cerrar (por ejemplo, estrategia de carga de imágenes en Cloudinary vs Cloudflare R2, o manejo inicial de credenciales/seed del admin único) antes de que yo autorice abrir la rama de la Iteración 3.

- **L2 (2026-12-13):** Decisiones y autorización del usuario (verbatim):
  > En realidad me gustaria no pagar mucho pipipi
  > oka
  > si go
  - Rama `feat/iter-3-auth-admin-panel` creada desde `e6cbfc3`. Decisiones cerradas: vistas públicas diferidas a Iteración 4, seed CLI `npm run db:seed:admin` por env vars (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`), y estrategia de imágenes costo \$0 con Cloudflare R2 opcional por env vars (`R2_*`) + fallback a URL HTTPS directa.

- **L3 (2026-12-13):** Cierre y verificación independiente de Iteración 3:
  - Work-unit commits en `feat/iter-3-auth-admin-panel`:
    - `ccdaf56` (`T1`): `better-auth` + `migrations/20261213170000_better_auth.sql` + `schema.ts` + `createAuth` + `requireAdminSession()` + `npm run db:seed:admin` + `.env.example`.
    - `a31c87e` (`T2`): `AdminEventoService`, `AdminProductoraService`, `AdminCoberturaService`, `UbigeoQueryService` y contenedor DI (`src/infrastructure/container.ts`).
    - `557e50b` (`T3`): `/api/auth/[...all]`, `/api/ubigeo`, `src/proxy.ts` (Next.js 16) y Server Actions protegidas (`src/app/admin/actions.ts` + `admin-action-executor.ts`).
    - `0374879` (`T4`): Puerto `MediaStorage`, adaptador Cloudflare R2 SigV4 opcional sin dependencias extra (`R2MediaStorage`) y `POST /api/admin/uploads/presign`.
    - `e2580e5` (`T5`): Panel privado `/admin` (`/admin/login`, layout protegido, Eventos con UBIGEO en cascada/estados/Coberturas y Productoras).
    - `1f0225d` (`T6`): Corrección de los 2 bloqueantes detectados por verificador independiente (`odd-verifier`):
      1. `S5` (crítico): agregado `src/infrastructure/auth/page-session.ts` (`React.cache` `requireAdminPageSession()`) invocado al inicio de `ProtectedAdminLayout` y de cada `page.tsx` protegido (cierra bypass por navegación parcial RSC en Next.js 16 App Router).
      2. `S3` (medio): validación de enums movida dentro de `executeTransitionEventoEstado` y `executeAssignCobertura` *después* de `authorizeAdmin()`, garantizando `UNAUTHORIZED` ante requests sin sesión + tests de regresión cubriendo los 9 ejecutores con headers vacíos y cookies falsificadas.
      - También aplicadas 2 mejoras menores: validación de UUID en `AdminEventoService.getById` (evita PostgreSQL `22P02` en rutas dinámicas) y reset limpio de `MediaUrlField` tras crear productora.
  - Recheck independiente (`odd-verifier`): **PASS** en `S1–S6`, sin bloqueantes abiertos.
  - Evidencia final observada: `npm test` (**17 archivos, 71/71 tests** en verde), `npm run typecheck` (exit 0), `npm run lint` (exit 0), `npm run build` (Next.js 16.5.1 Turbopack exit 0 con `ƒ Proxy (Middleware)` y rutas `/admin/*` y `/api/*` dinámicas).
  - Próximo paso: Revisar/mergear `feat/iter-3-auth-admin-panel` en `main` (pendiente de decisión del usuario) e iniciar Iteración 4 (vistas públicas: Agenda con filtros combinables, Calendario mensual, detalle `/eventos/[slug]` con `.ics`/Google Calendar, perfil `/productoras/[slug]` y SEO/OG).
