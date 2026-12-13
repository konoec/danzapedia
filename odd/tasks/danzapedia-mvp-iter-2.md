# Danzapedia MVP — Iteración 2: Persistencia PostgreSQL (Drizzle + Amplify Gen 3), UBIGEO INEI y Repositorios (TDD)

- **Objective:** Implementar la capa de persistencia PostgreSQL 17 con Drizzle ORM y migraciones SQL planas compatibles con AWS Amplify Gen 3 (`migrations/YYYYMMDDHHMMSS_*.sql`), el catálogo oficial completo de UBIGEO INEI desde Datos Abiertos con seed idempotente, y los puertos/repositorios verificados con TDD de integración en Vitest + PGlite.
- **Branch:** `feat/iter-2-db-drizzle-ubigeo` (base: `5aeed9d`) | **Delivery strategy:** `ask-on-risk` | **Forecast:** ~1,400 authored changed lines (excluding lockfile and `data/ubigeo-inei.json` dataset) | **Test runner:** `npx vitest run`

## Specs

- **S1 — Tooling DB dual y runner de migraciones compatible con AWS Amplify Gen 3:**
  - Authorized scope: Instalar `drizzle-orm`, `pg`, `@types/pg`, `drizzle-kit`, `@electric-sql/pglite` y `tsx`; implementar cliente dual (`pg` para producción/Amplify Gen 3 y `@electric-sql/pglite` para tests en Vitest) y runner de migraciones (`src/infrastructure/db/migrator.ts`) que ejecuta en orden los archivos planos `migrations/YYYYMMDDHHMMSS_*.sql`.
  - Verbatim requirements: `"esquema PostgreSQL con Drizzle, migraciones SQL compatibles con AWS Amplify Gen 3"`, `"tests de integración con Vitest + PGlite"`, `"desde datos abiertos autorizo"`.
  - Acceptance & checks: Tests RED→GREEN en Vitest verificando carga limpia de `migrations/*.sql` sobre PGlite in-memory, tracking idempotente de migraciones aplicadas y detección de migraciones ya aplicadas.
  - Assumptions: Driver `pg` (`node-postgres`) en runtime Node, IDs `uuid` nativos (`gen_random_uuid()`), sin tablas de Better Auth en Iteración 2 (diferidas a Iteración 3) y sin políticas RLS de Data API PostgREST.

- **S2 — Esquema PostgreSQL 17 y schema Drizzle 1:1 con `src/domain/`:**
  - Authorized scope: Crear `migrations/20261213160000_initial_schema.sql` y `src/infrastructure/db/schema.ts` cubriendo `ubigeo_departamentos`, `ubigeo_provincias`, `ubigeo_distritos`, `eventos`, `productoras` y `coberturas_evento`, con enums PostgreSQL (`evento_tipo`, `evento_estado`, `plataforma_cobertura`, `tipo_cobertura`), FK compuesta jerárquica de UBIGEO, `CHECK` de prefijos UBIGEO, `CHECK` de `fecha_fin > fecha_inicio`, `CHECK` de integridad para `estado = 'PUBLICADO'`, `UNIQUE` de slugs y tupla `(evento_id, productora_id, plataforma, tipo_cobertura)`, e índices para filtros públicos.
  - Verbatim requirements: `"Validación estricta de integridad en backend (un distrito debe pertenecer a su provincia y la provincia a su departamento)."`, `"Integridad de publicación: No se puede pasar un evento a PUBLICADO sin tener completos y válidos al menos titulo, tipo, fecha_inicio, ubigeo_codigo, lugar y maps_url."`, `"Sin duplicados por la combinación (evento_id, productora_id, plataforma, tipo_cobertura)."`.
  - Acceptance & checks: Tests RED→GREEN en PGlite verificando rechazo SQL de distrito con provincia/departamento inconsistente, `fecha_fin <= fecha_inicio`, `PUBLICADO` incompleto, slugs duplicados, cobertura duplicada de 4 claves y cascada `ON DELETE`.

- **S3 — Catálogo oficial completo UBIGEO INEI (Datos Abiertos) + Seed idempotente + `UbigeoRepository`:**
  - Authorized scope: Incorporar snapshot versionado oficial INEI proveniente de Datos Abiertos del Perú en `data/ubigeo-inei.json` (con metadata de fuente y fecha), implementar seed idempotente (`src/infrastructure/db/seed-ubigeo.ts` + CLI `npm run db:seed:ubigeo`) y `UbigeoRepository` (puerto en `src/application/ports/ubigeo-repository.ts`, implementación en `src/infrastructure/repositories/ubigeo-repository.ts`) con consultas en cascada y adaptador a `UbigeoCatalog`.
  - Verbatim requirements: `"origen del catálogo oficial completo de UBIGEO INEI"`, `"Catálogo cerrado Departamento -> Provincia -> Distrito (UBIGEO oficial del INEI de 6 dígitos, cargado mediante seed)."`, `"desde datos abiertos autorizo"`.
  - Acceptance & checks: Tests RED→GREEN en PGlite validando el 100% del catálogo oficial cargado (conteos exactos de departamentos/provincias/distritos, cada distrito pasa `validateUbigeoHierarchy`, cero huérfanos), doble ejecución idempotente del seed, y consultas en cascada por departamento/provincia/distrito.

- **S4 — `ProductoraRepository` y `CoberturaRepository`:**
  - Authorized scope: Definir puertos en `src/application/ports/` e implementar repositorios Drizzle para `Productora` (CRUD, lookup por id/slug, eventos próximos y pasados cubiertos para mini-perfil público) y `CoberturaEvento` (alta/baja por evento con validación de dominio, detección de duplicados de 4 claves y cálculo de `tiene_en_vivo`).
  - Verbatim requirements: `"Entidad Productora (catálogo reutilizable): id, slug, nombre, logo_url, youtube_url, tiktok_url, facebook_url, instagram_url."`, `"Mini-perfil público de Productora: Muestra sus canales oficiales, próximos concursos/festivales que cubrirá y eventos pasados cubiertos."`, `"Un evento expone tiene_en_vivo = true automáticamente si posee al menos una cobertura con tipo_cobertura = EN_VIVO."`.
  - Acceptance & checks: Tests RED→GREEN en PGlite para CRUD de productora, rechazo de slug duplicado, alta/baja de cobertura, rechazo de duplicado de 4 claves (permitiendo distinto `tipo_cobertura`), `tiene_en_vivo` automático y separación de próximos vs pasados en perfil de productora (excluyendo `BORRADOR`).

- **S5 — `EventoRepository` y consultas públicas filtradas/paginadas:**
  - Authorized scope: Definir puerto en `src/application/ports/evento-repository.ts` e implementar `EventoRepository` en `src/infrastructure/repositories/evento-repository.ts`: CRUD de borradores parciales, transición validada a `PUBLICADO`/`CANCELADO`/`BORRADOR`, lectura de detalle por id/slug con ubicación UBIGEO completa y coberturas, y consulta pública paginada con filtros combinables (`departamento`, `provincia`, `distrito`, `tipo`, `mes`/rango de fechas incluyendo solapamiento multi-día en `America/Lima`, `soloEnVivo`, búsqueda de texto libre en `titulo`/`lugar`/`organizador`) ordenada por `fecha_inicio` ascendente.
  - Verbatim requirements: `"Filtros combinables: departamento, provincia, distrito, tipo, mes (YYYY-MM) + accesos rápidos (Hoy, Este fin de semana, Este mes), toggle solo con transmisión en vivo (tiene_en_vivo) y búsqueda por texto libre (título, lugar, organizador)."`, `"Resultados paginados y ordenados por fecha_inicio más próxima."`, `"BORRADOR: Solo visible en el panel admin"`, `"PUBLICADO: Visible en agenda, calendario y búsquedas."`, `"CANCELADO: Visible con etiqueta destacada roja de cancelación."`.
  - Acceptance & checks: Tests RED→GREEN en PGlite cubriendo borradores parciales, bloqueo de publicación incompleta, visibilidad pública (`PUBLICADO | CANCELADO`, nunca `BORRADOR`), filtros combinables en cascada, solapamiento multi-día con bordes `America/Lima` UTC-5, `soloEnVivo`, búsqueda case-insensitive en título/lugar/organizador, y paginación ordenada.

- **S6 — Verificación completa de Iteración 2:**
  - Authorized scope: Ejecutar suite completa (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`) y verificación independiente por tratarse de cambios de alto riesgo (esquema SQL, migraciones, dependencias).
  - Acceptance & checks: Todos los tests de dominio + integración PGlite pasan en verde, `typecheck`, `lint` y `next build` salen con código 0, y verificador independiente devuelve PASS en `S1–S6`.

## Tasks

- [x] **T1** (`S1`) | route: `inline` (setup secuencial de dependencias, cliente DB y migrator) | risk: `item 5 (dependencies & DB tooling)` | status: `done` | commit: `4ee177f` — Instalar dependencias DB/Drizzle/PGlite y crear cliente dual + runner de `migrations/*.sql` con TDD.
- [x] **T2** (`S2`) | route: `inline` (esquema SQL inicial y mapeo Drizzle cohesivo) | risk: `item 1, item 5 (initial PostgreSQL schema & migrations)` | status: `done` | commit: `92668f9` — Implementar `migrations/20261213160000_initial_schema.sql` y `src/infrastructure/db/schema.ts` + tests de constraints en PGlite.
- [x] **T3** (`S3`) | route: `inline` (descarga/normalización de Datos Abiertos + seed + `UbigeoRepository`) | risk: `item 1 (authoritative UBIGEO catalog dataset & seed)` | status: `done` | commit: `ccf4b42` — Incorporar catálogo oficial UBIGEO INEI desde Datos Abiertos (25/196/1,874), seed idempotente y `UbigeoRepository` con TDD.
- [x] **T4** (`S4`) | route: `inline` (puertos y repositorios cohesivos ~250 líneas) | risk: `none` | status: `done` | commit: `7356984` — Implementar `ProductoraRepository` y `CoberturaRepository` con tests de integración en PGlite.
- [x] **T5** (`S5`) | route: `inline` (puerto y repositorio de eventos con filtros combinables ~300 líneas) | risk: `none` | status: `done` | commit: `83363da` — Implementar `EventoRepository` (CRUD, estados y filtros públicos paginados) con tests de integración en PGlite.
- [x] **T6** (`S1-S6`) | route: `inline` + `delegated verifier` (cubre risk items 1 & 5) | risk: `item 1, item 5` | status: `done` | commit: `b2f9657` — Ejecutar suite completa (`vitest`, `typecheck`, `lint`, `next build`) y verificación independiente.

## Log

- **L1 (2026-12-13):** Solicitud original del usuario para Iteración 2 (verbatim):
  > Retoma el proyecto **Danzapedia** en esta nueva sesión. La Iteración 1 ya fue mergeada en `main`.
  > Antes de proponer nada, revisa directamente las fuentes reales del proyecto:
  > 1. Consulta la memoria de **Engram** (`architecture/mvp-domain-and-stack`, `milestone/iter-1-bootstrap-domain` y cualquier nota guardada de `danzapedia`).
  > 2. Lee `odd/tasks/danzapedia-mvp-iter-1.md`, `package.json` y los contratos reales que ya implementaste en `src/domain/`.
  > Mantente estrictamente en **modo solo lectura** (no crees ni modifiques archivos todavía) y respóndeme con:
  > 1. Un resumen breve de lo que recuperaste de Engram y del código actual en `main`.
  > 2. Tu propuesta concreta para la **Iteración 2** alineada exactamente con lo que ya definiste en la arquitectura original (esquema PostgreSQL con Drizzle, migraciones SQL compatibles con AWS Amplify Gen 3, origen del catálogo oficial completo de UBIGEO INEI y tests de integración con Vitest + PGlite).
  > 3. El desglose de tareas TDD y cualquier decisión técnica que debamos cerrar antes de que yo autorice iniciar la rama de la Iteración 2.

- **L2 (2026-12-13):** Autorización del usuario (verbatim):
  > desde datos abiertos autorizo
  - Rama `feat/iter-2-db-drizzle-ubigeo` creada desde `5aeed9d`. Plan aprobado con: `pg` + `uuid`, migraciones planas `migrations/YYYYMMDDHHMMSS_*.sql` compatibles con AWS Amplify Gen 3, Better Auth diferido a Iteración 3, y catálogo UBIGEO INEI oficial desde Datos Abiertos.

- **L3 (2026-12-13):** Cierre y verificación independiente de Iteración 2:
  - Fuente oficial UBIGEO INEI descargada desde Plataforma Nacional de Datos Abiertos del Perú (`UBIGEODISTRITOS.XLSX`, actualizado `2025-12-17`): **25 departamentos, 196 provincias y 1,874 distritos** versionados en `data/ubigeo-inei.json`, validados al 100% contra `validateUbigeoHierarchy`.
  - Hallazgos reales resueltos durante pruebas y verificación independiente:
    - PostgreSQL `ON DELETE RESTRICT` retorna SQLSTATE `23001` (`restrict_violation`, no `23503`): manejado en `pg-errors.ts` y `DrizzleProductoraRepository.delete()`.
    - Arranque en frío paralelo de PGlite WASM en Vitest superaba 5s: `testTimeout` ajustado a `15_000` en `vitest.config.mts` (`0e20e7c`).
    - Verificador independiente (`odd-verifier`) detectó 2 bloqueantes en `S5`: filtros UBIGEO encadenados con `else if` en lugar de `AND`, y `EventoRepository.update()` permitiendo vaciar campos obligatorios en estado `CANCELADO`. Ambos corregidos + `chk_eventos_publicacion` endurecido a `estado = 'BORRADOR' OR (...)` + tests de regresión (`b2f9657`).
  - Recheck independiente (`odd-verifier`): **PASS** en `S1–S6`, sin bloqueantes abiertos.
  - Evidencia final observada: `npm test` (12 archivos, 59/59 tests en verde), `npm run typecheck` (exit 0), `npm run lint` (exit 0), `npm run build` (Next.js 16.5.1 Turbopack exit 0).
  - Próximo paso: Revisar/mergear `feat/iter-2-db-drizzle-ubigeo` en `main` (pendiente de decisión del usuario) e iniciar Iteración 3 (Better Auth admin único + endpoints/panel admin + vistas públicas).
