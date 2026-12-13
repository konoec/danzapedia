import { relations, sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  EVENTO_ESTADOS,
  EVENTO_TIPOS,
  PLATAFORMAS_COBERTURA,
  TIPOS_COBERTURA,
} from "@/domain";

export const eventoTipoEnum = pgEnum("evento_tipo", EVENTO_TIPOS);
export const eventoEstadoEnum = pgEnum("evento_estado", EVENTO_ESTADOS);
export const plataformaCoberturaEnum = pgEnum(
  "plataforma_cobertura",
  PLATAFORMAS_COBERTURA,
);
export const tipoCoberturaEnum = pgEnum("tipo_cobertura", TIPOS_COBERTURA);

export const ubigeoDepartamentos = pgTable(
  "ubigeo_departamentos",
  {
    codigo: char("codigo", { length: 2 }).primaryKey(),
    nombre: text("nombre").notNull(),
  },
  (table) => [
    check(
      "chk_ubigeo_departamentos_codigo",
      sql`${table.codigo} ~ '^[0-9]{2}$' AND ${table.codigo} <> '00'`,
    ),
    check("chk_ubigeo_departamentos_nombre", sql`btrim(${table.nombre}) <> ''`),
  ],
);

export const ubigeoProvincias = pgTable(
  "ubigeo_provincias",
  {
    codigo: char("codigo", { length: 4 }).primaryKey(),
    departamento_codigo: char("departamento_codigo", { length: 2 })
      .notNull()
      .references(() => ubigeoDepartamentos.codigo, {
        onUpdate: "restrict",
        onDelete: "restrict",
      }),
    nombre: text("nombre").notNull(),
  },
  (table) => [
    unique("uq_ubigeo_provincias_codigo_departamento").on(
      table.codigo,
      table.departamento_codigo,
    ),
    index("idx_ubigeo_provincias_departamento").on(table.departamento_codigo),
    check(
      "chk_ubigeo_provincias_codigo",
      sql`${table.codigo} ~ '^[0-9]{4}$' AND ${table.codigo} <> '0000' AND left(${table.codigo}, 2) = ${table.departamento_codigo}`,
    ),
    check("chk_ubigeo_provincias_nombre", sql`btrim(${table.nombre}) <> ''`),
  ],
);

export const ubigeoDistritos = pgTable(
  "ubigeo_distritos",
  {
    codigo: char("codigo", { length: 6 }).primaryKey(),
    provincia_codigo: char("provincia_codigo", { length: 4 }).notNull(),
    departamento_codigo: char("departamento_codigo", { length: 2 }).notNull(),
    nombre: text("nombre").notNull(),
  },
  (table) => [
    foreignKey({
      name: "fk_ubigeo_distritos_provincia_departamento",
      columns: [table.provincia_codigo, table.departamento_codigo],
      foreignColumns: [
        ubigeoProvincias.codigo,
        ubigeoProvincias.departamento_codigo,
      ],
    })
      .onUpdate("restrict")
      .onDelete("restrict"),
    index("idx_ubigeo_distritos_provincia").on(table.provincia_codigo),
    index("idx_ubigeo_distritos_departamento").on(table.departamento_codigo),
    check(
      "chk_ubigeo_distritos_codigo",
      sql`${table.codigo} ~ '^[0-9]{6}$' AND ${table.codigo} <> '000000' AND left(${table.codigo}, 4) = ${table.provincia_codigo} AND left(${table.codigo}, 2) = ${table.departamento_codigo}`,
    ),
    check("chk_ubigeo_distritos_nombre", sql`btrim(${table.nombre}) <> ''`),
  ],
);

export const eventos = pgTable(
  "eventos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    titulo: text("titulo").notNull(),
    tipo: eventoTipoEnum("tipo").notNull(),
    estado: eventoEstadoEnum("estado").notNull().default("BORRADOR"),
    fecha_inicio: timestamp("fecha_inicio", {
      withTimezone: true,
      mode: "date",
    }),
    fecha_fin: timestamp("fecha_fin", {
      withTimezone: true,
      mode: "date",
    }),
    ubigeo_codigo: char("ubigeo_codigo", { length: 6 }).references(
      () => ubigeoDistritos.codigo,
      { onUpdate: "restrict", onDelete: "restrict" },
    ),
    lugar: text("lugar"),
    maps_url: text("maps_url"),
    organizador: text("organizador"),
    modalidad_ingreso: text("modalidad_ingreso"),
    bases_url: text("bases_url"),
    contacto_url: text("contacto_url"),
    afiche_url: text("afiche_url"),
    descripcion: text("descripcion"),
    created_at: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updated_at: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_eventos_estado_fecha_inicio").on(
      table.estado,
      table.fecha_inicio,
    ),
    index("idx_eventos_ubigeo_codigo").on(table.ubigeo_codigo),
    index("idx_eventos_tipo").on(table.tipo),
    check("chk_eventos_slug", sql`btrim(${table.slug}) <> ''`),
    check("chk_eventos_titulo", sql`btrim(${table.titulo}) <> ''`),
    check(
      "chk_eventos_fechas",
      sql`${table.fecha_fin} IS NULL OR (${table.fecha_inicio} IS NOT NULL AND ${table.fecha_fin} > ${table.fecha_inicio})`,
    ),
    check(
      "chk_eventos_publicacion",
      sql`${table.estado} = 'BORRADOR' OR (btrim(${table.titulo}) <> '' AND ${table.fecha_inicio} IS NOT NULL AND ${table.ubigeo_codigo} IS NOT NULL AND ${table.lugar} IS NOT NULL AND btrim(${table.lugar}) <> '' AND ${table.maps_url} IS NOT NULL AND btrim(${table.maps_url}) <> '')`,
    ),
  ],
);

export const productoras = pgTable(
  "productoras",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    nombre: text("nombre").notNull(),
    logo_url: text("logo_url"),
    youtube_url: text("youtube_url"),
    tiktok_url: text("tiktok_url"),
    facebook_url: text("facebook_url"),
    instagram_url: text("instagram_url"),
    created_at: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updated_at: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("chk_productoras_slug", sql`btrim(${table.slug}) <> ''`),
    check("chk_productoras_nombre", sql`btrim(${table.nombre}) <> ''`),
  ],
);

export const coberturasEvento = pgTable(
  "coberturas_evento",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    evento_id: uuid("evento_id")
      .notNull()
      .references(() => eventos.id, { onDelete: "cascade" }),
    productora_id: uuid("productora_id")
      .notNull()
      .references(() => productoras.id, { onDelete: "restrict" }),
    plataforma: plataformaCoberturaEnum("plataforma").notNull(),
    tipo_cobertura: tipoCoberturaEnum("tipo_cobertura").notNull(),
    url: text("url").notNull(),
    created_at: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updated_at: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("uq_coberturas_evento_4key").on(
      table.evento_id,
      table.productora_id,
      table.plataforma,
      table.tipo_cobertura,
    ),
    index("idx_coberturas_evento_evento_id").on(table.evento_id),
    index("idx_coberturas_evento_productora_id").on(table.productora_id),
    index("idx_coberturas_evento_en_vivo")
      .on(table.evento_id)
      .where(sql`${table.tipo_cobertura} = 'EN_VIVO'`),
    check("chk_coberturas_evento_url", sql`btrim(${table.url}) <> ''`),
  ],
);

export const ubigeoDepartamentosRelations = relations(
  ubigeoDepartamentos,
  ({ many }) => ({
    provincias: many(ubigeoProvincias),
    distritos: many(ubigeoDistritos),
  }),
);

export const ubigeoProvinciasRelations = relations(
  ubigeoProvincias,
  ({ one, many }) => ({
    departamento: one(ubigeoDepartamentos, {
      fields: [ubigeoProvincias.departamento_codigo],
      references: [ubigeoDepartamentos.codigo],
    }),
    distritos: many(ubigeoDistritos),
  }),
);

export const ubigeoDistritosRelations = relations(
  ubigeoDistritos,
  ({ one, many }) => ({
    provincia: one(ubigeoProvincias, {
      fields: [ubigeoDistritos.provincia_codigo],
      references: [ubigeoProvincias.codigo],
    }),
    departamento: one(ubigeoDepartamentos, {
      fields: [ubigeoDistritos.departamento_codigo],
      references: [ubigeoDepartamentos.codigo],
    }),
    eventos: many(eventos),
  }),
);

export const eventosRelations = relations(eventos, ({ one, many }) => ({
  distrito: one(ubigeoDistritos, {
    fields: [eventos.ubigeo_codigo],
    references: [ubigeoDistritos.codigo],
  }),
  coberturas: many(coberturasEvento),
}));

export const productorasRelations = relations(productoras, ({ many }) => ({
  coberturas: many(coberturasEvento),
}));

export const coberturasEventoRelations = relations(
  coberturasEvento,
  ({ one }) => ({
    evento: one(eventos, {
      fields: [coberturasEvento.evento_id],
      references: [eventos.id],
    }),
    productora: one(productoras, {
      fields: [coberturasEvento.productora_id],
      references: [productoras.id],
    }),
  }),
);

export const authUsers = pgTable(
  "auth_users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("chk_auth_users_name", sql`btrim(${table.name}) <> ''`),
    check("chk_auth_users_email", sql`btrim(${table.email}) <> ''`),
  ],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
  },
  (table) => [index("idx_auth_sessions_user_id").on(table.userId)],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("uq_auth_accounts_provider_account").on(
      table.providerId,
      table.accountId,
    ),
    index("idx_auth_accounts_user_id").on(table.userId),
  ],
);

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("idx_auth_verifications_identifier").on(table.identifier)],
);

export const authUsersRelations = relations(authUsers, ({ many }) => ({
  sessions: many(authSessions),
  accounts: many(authAccounts),
}));

export const authSessionsRelations = relations(authSessions, ({ one }) => ({
  user: one(authUsers, {
    fields: [authSessions.userId],
    references: [authUsers.id],
  }),
}));

export const authAccountsRelations = relations(authAccounts, ({ one }) => ({
  user: one(authUsers, {
    fields: [authAccounts.userId],
    references: [authUsers.id],
  }),
}));

export const dbSchema = {
  eventoTipoEnum,
  eventoEstadoEnum,
  plataformaCoberturaEnum,
  tipoCoberturaEnum,
  ubigeoDepartamentos,
  ubigeoProvincias,
  ubigeoDistritos,
  eventos,
  productoras,
  coberturasEvento,
  authUsers,
  authSessions,
  authAccounts,
  authVerifications,
  ubigeoDepartamentosRelations,
  ubigeoProvinciasRelations,
  ubigeoDistritosRelations,
  eventosRelations,
  productorasRelations,
  coberturasEventoRelations,
  authUsersRelations,
  authSessionsRelations,
  authAccountsRelations,
};

export type DanzapediaDbSchema = typeof dbSchema;
