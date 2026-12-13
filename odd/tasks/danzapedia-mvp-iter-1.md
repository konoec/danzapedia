# Danzapedia MVP — Iteración 1: Bootstrap + Dominio Puro (TDD)

- **Objective:** Bootstrap del proyecto Next.js 16 + TypeScript + Tailwind CSS + shadcn/ui + Vitest e implementación con TDD estricto del modelo de dominio, validaciones y reglas de negocio puras en `src/domain/`.
- **Branch:** `feat/iter-1-bootstrap-domain` (base: `cf38ad0`) | **Delivery strategy:** `ask-on-risk` | **Forecast:** ~900 authored changed lines (excluding lockfile/generated) | **Test runner:** `npx vitest run`

## Specs

- **S1 — Bootstrap del stack base y testing:**
  - Authorized scope: Inicializar Next.js (App Router, v16+, TypeScript, Tailwind CSS, shadcn/ui), sin edge runtime, y configurar Vitest para TDD estricto junto con la estructura mínima (`src/domain/`, `src/application/`, `src/infrastructure/`, `src/app/`).
  - Verbatim requirements: `"Framework: Next.js (App Router, v16+, TypeScript, Tailwind CSS, shadcn/ui), sin edge runtime."`, `"Testing: Vitest para aplicar TDD estricto sobre la lógica de dominio, validaciones y casos borde"`.
  - Acceptance & checks: `npm run typecheck`, `npm test` (`vitest run`), `npm run build` pasan en verde; Node runtime por defecto (sin `runtime = 'edge'`).
  - Assumptions: Uso de `npm` (Node v24.14.0 / npm 11.9.0 disponibles; `pnpm` no instalado).

- **S2 — Validación de URLs, Google Maps y slugs:**
  - Authorized scope: Validar URLs con protocolo `http://` o `https://`, validar `maps_url` como enlace válido de Google Maps, y generar slugs URL-friendly determinísticos.
  - Verbatim requirements: `"Todas las URLs (maps_url, bases_url, contacto_url, redes y coberturas) deben validar formato http:// o https:// (y maps_url debe corresponder a un enlace válido de Google Maps)."`
  - Acceptance & checks: Tests RED→GREEN en Vitest cubriendo URLs válidas (`http://`, `https://`), inválidas (`javascript:`, `ftp:`, sin esquema, malformadas), enlaces válidos de Google Maps (`maps.app.goo.gl`, `goo.gl/maps/...`, `maps.google.com`, `google.com/maps/...`, `google.com.pe/maps/...`) y rechazo de URLs que no son Google Maps; normalización de tildes/ñ/espacios en slugs.

- **S3 — Ubicación jerárquica del Perú (UBIGEO):**
  - Authorized scope: Validar formato de código UBIGEO INEI de 6 dígitos (`Departamento -> Provincia -> Distrito`) y verificar integridad jerárquica (un distrito pertenece a su provincia y la provincia a su departamento) contra catálogo cerrado inyectado.
  - Verbatim requirements: `"Catálogo cerrado Departamento -> Provincia -> Distrito (UBIGEO oficial del INEI de 6 dígitos, cargado mediante seed)."`, `"Validación estricta de integridad en backend (un distrito debe pertenecer a su provincia y la provincia a su departamento)."`, `"Sobre el distrito se guardan de forma obligatoria el campo lugar (coliseo, plaza o dirección) y maps_url (enlace de Google Maps para ubicar con exactitud la sede)."`
  - Acceptance & checks: Tests RED→GREEN en Vitest para códigos válidos/inválidos, consistencia de prefijos (`DD`, `DDPP`, `DDPPDD`) e integridad contra catálogo cerrado (distrito inexistente o inconsistente con provincia/departamento falla).

- **S4 — Reglas de fechas (`America/Lima`, UTC-5), calendario/agenda y exportación:**
  - Authorized scope: Manejo de `fecha_inicio` y `fecha_fin` opcional en `America/Lima` (UTC-5), expansión de días para Calendario mensual sin duplicar en Agenda, derivación temporal de evento pasado/finalizado, cálculo de ventanas rápidas (*Hoy*, *Este fin de semana*, *Este mes*, mes `YYYY-MM`) y generadores de enlace Google Calendar + archivo `.ics`.
  - Verbatim requirements: `"Reglas de fechas (America/Lima, UTC-5):"`, `"fecha_inicio obligatoria (fecha y hora)."`, `"fecha_fin opcional: la mayoría de concursos duran 1 día y se extienden hasta la madrugada sin hora exacta de término; en esos casos fecha_fin va vacío y el evento figura solo en su día de inicio."`, `"Si se registra fecha_fin (eventos confirmados de 2 o más días), debe ser estrictamente posterior a fecha_inicio; en el calendario mensual aparece en cada día del rango, pero en la vista Agenda se muestra una sola vez sin duplicarlo."`, `"accesos rápidos (Hoy, Este fin de semana, Este mes)"`, `"botón 'Agregar a mi calendario' (Google Calendar y descarga .ics)"`.
  - Acceptance & checks: Tests RED→GREEN en Vitest cubriendo borde de medianoche UTC vs UTC-5 (`America/Lima`), evento de 1 día sin `fecha_fin`, evento multi-día (`fecha_fin <= fecha_inicio` rechazado), expansión de días en Calendario vs aparición única en Agenda, solapamiento con filtro de mes/rango, derivación de evento pasado sin estado `FINALIZADO` en DB, y salida válida `.ics` (RFC 5545 básica) + URL Google Calendar.

- **S5 — Entidad Evento, estados (`BORRADOR | PUBLICADO | CANCELADO`) e integridad de publicación:**
  - Authorized scope: Tipos `CONCURSO` y `FESTIVAL`, estados `BORRADOR`, `PUBLICADO`, `CANCELADO` (decisión del usuario: sin `FINALIZADO` persistido en DB), borradores parciales, e invariante de publicación estricta.
  - Verbatim requirements: `"Tipos permitidos: Solo CONCURSO y FESTIVAL."`, `"BORRADOR: Solo visible en el panel admin (permite guardar avances parciales antes de publicar)."`, `"PUBLICADO: Visible en agenda, calendario y búsquedas."`, `"CANCELADO: Visible con etiqueta destacada roja de cancelación."`, `"Campos principales: id, slug, titulo, tipo, estado, fecha_inicio, fecha_fin (opc.), ubigeo_codigo, lugar, maps_url, organizador, modalidad_ingreso, bases_url, contacto_url, afiche_url, descripcion."`, `"Integridad de publicación: No se puede pasar un evento a PUBLICADO sin tener completos y válidos al menos titulo, tipo, fecha_inicio, ubigeo_codigo, lugar y maps_url."`, `"borrador, publicado y cancelado"`.
  - Acceptance & checks: Tests RED→GREEN en Vitest probando borradores parciales permitidos, bloqueo de transición a `PUBLICADO` cuando falta o es inválido cualquiera de los 6 campos requeridos (o URLs opcionales inválidas o `fecha_fin <= fecha_inicio`), y transiciones válidas hacia `CANCELADO` y visibilidad pública.

- **S6 — Productoras y CoberturaEvento:**
  - Authorized scope: Entidades `Productora` y `CoberturaEvento`, validación de plataformas, tipos de cobertura, URLs, regla de unicidad y cálculo automático de `tiene_en_vivo`.
  - Verbatim requirements: `"Entidad Productora (catálogo reutilizable): id, slug, nombre, logo_url, youtube_url, tiktok_url, facebook_url, instagram_url."`, `"plataforma: YOUTUBE, TIKTOK, FACEBOOK, INSTAGRAM."`, `"tipo_cobertura: EN_VIVO (transmisión del evento) o RESUMEN_VIDEOS (grabación/videos del evento)."`, `"Sin duplicados por la combinación (evento_id, productora_id, plataforma, tipo_cobertura)."`, `"Un evento expone tiene_en_vivo = true automáticamente si posee al menos una cobertura con tipo_cobertura = EN_VIVO."`
  - Acceptance & checks: Tests RED→GREEN en Vitest probando validación de redes/logo en `Productora`, validación de `CoberturaEvento`, detección de duplicado exacto por tupla de 4 claves (y permitir misma productora+plataforma con distinto `tipo_cobertura`), y cálculo automático de `tiene_en_vivo`.

## Tasks

- [x] **T1** (`S1`) | route: `inline` (bootstrap secuencial único, sin trigger de escritor paralelo) | risk: `item 5 (dependencies & tooling setup)` | status: `done` | commit: `6cd43d7` — Bootstrap Next.js 16 + TypeScript + Tailwind CSS + shadcn/ui + Vitest y estructura base.
- [x] **T2** (`S2, S3`) | route: `inline` (módulos puros cohesivos ~150 líneas) | risk: `none` | status: `done` | commit: `55c3dc8` — Implementar URLs/Google Maps, slugs y validación jerárquica UBIGEO con TDD en Vitest.
- [x] **T3** (`S4`) | route: `inline` (lógica temporal cohesiva ~200 líneas) | risk: `none` | status: `done` | commit: `edffbd8` — Implementar reglas de fechas `America/Lima`, rangos multi-día, estado pasado derivado, accesos rápidos y `.ics`/Google Calendar con TDD.
- [x] **T4** (`S5, S6`) | route: `inline` (reglas de dominio de Evento, Productora y Cobertura ~250 líneas) | risk: `none` | status: `done` | commit: `45be732` — Implementar `Evento` (`BORRADOR | PUBLICADO | CANCELADO`, integridad de publicación), `Productora` y `CoberturaEvento` (`tiene_en_vivo`, unicidad) con TDD.
- [x] **T5** (`S1-S6`) | route: `inline` + `delegated verifier` (cubre risk item 5 de T1 y verificación final de Iteración 1) | risk: `item 5` | status: `done` | commit: `final-iter-1` — Ejecutar suite completa (`vitest`, `typecheck`, `lint`, `next build`) y verificación independiente.

## Log

- **L1 (2026-12-13):** Solicitud original del usuario (verbatim):
  > Vamos a construir el MVP de **Danzapedia** ("Calendario de concursos y festivales de danzas folclóricas del Perú").
  > ## Stack y entorno objetivo
  > - **Framework:** Next.js (App Router, v16+, TypeScript, Tailwind CSS, shadcn/ui), sin edge runtime.
  > - **Infraestructura y backend:** Se desplegará en **AWS Amplify Gen 3** (plan Basic, PostgreSQL 17 serverless + Better Auth para el acceso admin).
  > - **Imágenes (afiches y logos):** Almacenamiento externo gratuito (Cloudinary o Cloudflare R2); no guardar archivos en disco local.
  > - **Testing:** **Vitest** para aplicar TDD estricto sobre la lógica de dominio, validaciones y casos borde (con opción de Playwright más adelante para flujos críticos).
  > ## Alcance funcional del MVP
  > ### 1. Actores
  > - **Visitante (sin registro):** Explora el calendario de concursos y festivales, filtra eventos, consulta qué productoras los transmiten en vivo o graban, agrega eventos a su calendario y comparte enlaces.
  > - **Administrador único (autenticado vía Better Auth):** Gestiona eventos, productoras y coberturas desde un panel privado.
  > - **Explícitamente fuera de v1:** Registro de usuarios públicos, formulario de "Sugerir evento" o bandeja de moderación, mapa interactivo, inscripciones/pagos, comentarios, notificaciones y otros tipos de eventos fuera de concursos y festivales.
  > ### 2. Ubicación jerárquica del Perú (UBIGEO)
  > - Catálogo cerrado **Departamento -> Provincia -> Distrito** (UBIGEO oficial del INEI de 6 dígitos, cargado mediante seed).
  > - Validación estricta de integridad en backend (un distrito debe pertenecer a su provincia y la provincia a su departamento).
  > - En la vista pública los filtros funcionan en cascada (al cambiar departamento se resetean provincia y distrito).
  > - Sobre el distrito se guardan de forma **obligatoria** el campo `lugar` (coliseo, plaza o dirección) y `maps_url` (enlace de Google Maps para ubicar con exactitud la sede).
  > ### 3. Eventos
  > - **Tipos permitidos:** Solo `CONCURSO` y `FESTIVAL`. (Las transmisiones en vivo y grabaciones no son eventos independientes, sino cobertura audiovisual asociada a un concurso o festival).
  > - **Estados:** `BORRADOR`, `PUBLICADO`, `CANCELADO`, `FINALIZADO`.
  >   - `BORRADOR`: Solo visible en el panel admin (permite guardar avances parciales antes de publicar).
  >   - `PUBLICADO`: Visible en agenda, calendario y búsquedas.
  >   - `CANCELADO`: Visible con etiqueta destacada roja de cancelación.
  >   - `FINALIZADO`: Oculto en "Próximos eventos", pero consultable al navegar a meses anteriores y desde el perfil de una productora.
  > - **Reglas de fechas (`America/Lima`, UTC-5):**
  >   - `fecha_inicio` obligatoria (fecha y hora).
  >   - `fecha_fin` **opcional**: la mayoría de concursos duran 1 día y se extienden hasta la madrugada sin hora exacta de término; en esos casos `fecha_fin` va vacío y el evento figura **solo en su día de inicio**.
  >   - Si se registra `fecha_fin` (eventos confirmados de 2 o más días), debe ser estrictamente posterior a `fecha_inicio`; en el calendario mensual aparece en cada día del rango, pero en la vista Agenda se muestra **una sola vez** sin duplicarlo.
  > - **Campos principales:** `id`, `slug`, `titulo`, `tipo`, `estado`, `fecha_inicio`, `fecha_fin` (opc.), `ubigeo_codigo`, `lugar`, `maps_url`, `organizador`, `modalidad_ingreso`, `bases_url`, `contacto_url`, `afiche_url`, `descripcion`.
  > - **Integridad de publicación:** No se puede pasar un evento a `PUBLICADO` sin tener completos y válidos al menos `titulo`, `tipo`, `fecha_inicio`, `ubigeo_codigo`, `lugar` y `maps_url`.
  > - **URLs:** Todas las URLs (`maps_url`, `bases_url`, `contacto_url`, redes y coberturas) deben validar formato `http://` o `https://` (y `maps_url` debe corresponder a un enlace válido de Google Maps).
  > ### 4. Productoras y cobertura audiovisual de los eventos
  > - **Entidad `Productora` (catálogo reutilizable):** `id`, `slug`, `nombre`, `logo_url`, `youtube_url`, `tiktok_url`, `facebook_url`, `instagram_url`.
  > - **Entidad `CoberturaEvento`:** Asocia a una `Productora` con un `Evento` (concurso o festival) indicando quién lo cubre:
  >   - `plataforma`: `YOUTUBE`, `TIKTOK`, `FACEBOOK`, `INSTAGRAM`.
  >   - `tipo_cobertura`: `EN_VIVO` (transmisión del evento) o `RESUMEN_VIDEOS` (grabación/videos del evento).
  >   - `url`: enlace directo a la transmisión, canal o perfil (validado).
  > - **Reglas de cobertura:**
  >   - Sin duplicados por la combinación `(evento_id, productora_id, plataforma, tipo_cobertura)`.
  >   - Un evento expone `tiene_en_vivo = true` automáticamente si posee al menos una cobertura con `tipo_cobertura = EN_VIVO`.
  > - **Mini-perfil público de Productora:** Muestra sus canales oficiales, próximos concursos/festivales que cubrirá y eventos pasados cubiertos.
  > ### 5. Vistas públicas y panel admin
  > - **Vista pública principal:**
  >   - Vista **Agenda cronológica** (por defecto en móvil) + Vista **Calendario mensual**.
  >   - Filtros combinables: `departamento`, `provincia`, `distrito`, `tipo`, `mes` (`YYYY-MM`) + accesos rápidos (*Hoy*, *Este fin de semana*, *Este mes*), toggle `solo con transmisión en vivo` (`tiene_en_vivo`) y búsqueda por texto libre (título, lugar, organizador).
  >   - Resultados paginados y ordenados por `fecha_inicio` más próxima.
  > - **Ficha del evento:** Afiche, datos completos, botón "Cómo llegar" (usando `maps_url`), bloque **"Dónde verlo / Quién cubre"** con botones directos a las productoras y plataformas, botón **"Agregar a mi calendario"** (Google Calendar y descarga `.ics`), botón compartir/copiar enlace y **metadatos Open Graph (SSR)** para que al compartir por WhatsApp o TikTok aparezca el afiche, título y fecha.
  > - **Panel Admin privado:** CRUD de Eventos (con cambio de estado y selector de UBIGEO en cascada), CRUD de Productoras y asignación de Coberturas por evento.

- **L2 (2026-12-13):** Cambio de requerimiento confirmado por el usuario (verbatim):
  > creo que estado finalizado no es necesario es que un evento o esta Publicado o no y ya, porque los cancelados se eliminan de manera logica y ya no aparecen y los finalizados ya se sabe pq ya paso su fecha de inicio, pero no es necesario verlos creo yo que opinas
  > borrador, publicado y cancelado
  - Decisión aplicada: `S5` usa 3 estados persistidos (`BORRADOR | PUBLICADO | CANCELADO`); el estado "pasado/finalizado" se deriva de `fecha_inicio`/`fecha_fin` en `America/Lima` (`S4`).

- **L3 (2026-12-13):** Autorización del usuario (verbatim):
  > Autorizo arrancar la Iteración 1. Ya registré danzapedia en Engram, así que puedes guardar las decisiones y la tarea en odd/tasks/ y Engram. Avanza con rama de feature y TDD estricto.
  - Rama creada: `feat/iter-1-bootstrap-domain` desde `cf38ad0`. Decisión de arquitectura guardada en Engram (`id: 2`, `architecture/mvp-domain-and-stack`).

- **L4 (2026-12-13):** Cierre y verificación de Iteración 1:
  - Verificador independiente (`odd-verifier`): **PASS** en `S1`..`S6`, sin bloqueantes. Se incorporó 1 test adicional en `src/domain/events/evento.test.ts` para cubrir `transitionEventoEstado(invalid, "PUBLICADO", catalog)` con rango de fechas y URL opcional inválidos.
  - Evidencia final observada: `npm test` (7 archivos, 45/45 tests en verde), `npm run typecheck` (exit 0), `npm run lint` (exit 0), `npm run build` (Next.js 16.5.1 Turbopack exit 0).
  - Próximo paso: Iteración 2 (esquema PostgreSQL con Drizzle ORM, migraciones, seed oficial UBIGEO INEI y tests de integración con Vitest + PGlite).
