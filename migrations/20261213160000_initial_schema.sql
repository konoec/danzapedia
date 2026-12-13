-- initial_schema
-- Core Danzapedia MVP PostgreSQL 17 schema (compatible with AWS Amplify Gen 3)

CREATE TYPE evento_tipo AS ENUM ('CONCURSO', 'FESTIVAL');
CREATE TYPE evento_estado AS ENUM ('BORRADOR', 'PUBLICADO', 'CANCELADO');
CREATE TYPE plataforma_cobertura AS ENUM ('YOUTUBE', 'TIKTOK', 'FACEBOOK', 'INSTAGRAM');
CREATE TYPE tipo_cobertura AS ENUM ('EN_VIVO', 'RESUMEN_VIDEOS');

CREATE TABLE ubigeo_departamentos (
  codigo char(2) PRIMARY KEY,
  nombre text NOT NULL,
  CONSTRAINT chk_ubigeo_departamentos_codigo CHECK (
    codigo ~ '^[0-9]{2}$' AND codigo <> '00'
  ),
  CONSTRAINT chk_ubigeo_departamentos_nombre CHECK (btrim(nombre) <> '')
);

CREATE TABLE ubigeo_provincias (
  codigo char(4) PRIMARY KEY,
  departamento_codigo char(2) NOT NULL
    REFERENCES ubigeo_departamentos(codigo)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  nombre text NOT NULL,
  CONSTRAINT uq_ubigeo_provincias_codigo_departamento UNIQUE (codigo, departamento_codigo),
  CONSTRAINT chk_ubigeo_provincias_codigo CHECK (
    codigo ~ '^[0-9]{4}$'
    AND codigo <> '0000'
    AND left(codigo, 2) = departamento_codigo
  ),
  CONSTRAINT chk_ubigeo_provincias_nombre CHECK (btrim(nombre) <> '')
);

CREATE INDEX idx_ubigeo_provincias_departamento
  ON ubigeo_provincias (departamento_codigo);

CREATE TABLE ubigeo_distritos (
  codigo char(6) PRIMARY KEY,
  provincia_codigo char(4) NOT NULL,
  departamento_codigo char(2) NOT NULL,
  nombre text NOT NULL,
  CONSTRAINT fk_ubigeo_distritos_provincia_departamento
    FOREIGN KEY (provincia_codigo, departamento_codigo)
    REFERENCES ubigeo_provincias(codigo, departamento_codigo)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT chk_ubigeo_distritos_codigo CHECK (
    codigo ~ '^[0-9]{6}$'
    AND codigo <> '000000'
    AND left(codigo, 4) = provincia_codigo
    AND left(codigo, 2) = departamento_codigo
  ),
  CONSTRAINT chk_ubigeo_distritos_nombre CHECK (btrim(nombre) <> '')
);

CREATE INDEX idx_ubigeo_distritos_provincia
  ON ubigeo_distritos (provincia_codigo);

CREATE INDEX idx_ubigeo_distritos_departamento
  ON ubigeo_distritos (departamento_codigo);

CREATE TABLE eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  titulo text NOT NULL,
  tipo evento_tipo NOT NULL,
  estado evento_estado NOT NULL DEFAULT 'BORRADOR',
  fecha_inicio timestamptz,
  fecha_fin timestamptz,
  ubigeo_codigo char(6)
    REFERENCES ubigeo_distritos(codigo)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  lugar text,
  maps_url text,
  organizador text,
  modalidad_ingreso text,
  bases_url text,
  contacto_url text,
  afiche_url text,
  descripcion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_eventos_slug CHECK (btrim(slug) <> ''),
  CONSTRAINT chk_eventos_titulo CHECK (btrim(titulo) <> ''),
  CONSTRAINT chk_eventos_fechas CHECK (
    fecha_fin IS NULL OR (fecha_inicio IS NOT NULL AND fecha_fin > fecha_inicio)
  ),
  CONSTRAINT chk_eventos_publicacion CHECK (
    estado <> 'PUBLICADO' OR (
      btrim(titulo) <> ''
      AND fecha_inicio IS NOT NULL
      AND ubigeo_codigo IS NOT NULL
      AND lugar IS NOT NULL AND btrim(lugar) <> ''
      AND maps_url IS NOT NULL AND btrim(maps_url) <> ''
    )
  )
);

CREATE INDEX idx_eventos_estado_fecha_inicio
  ON eventos (estado, fecha_inicio);

CREATE INDEX idx_eventos_ubigeo_codigo
  ON eventos (ubigeo_codigo);

CREATE INDEX idx_eventos_tipo
  ON eventos (tipo);

CREATE TABLE productoras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  nombre text NOT NULL,
  logo_url text,
  youtube_url text,
  tiktok_url text,
  facebook_url text,
  instagram_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_productoras_slug CHECK (btrim(slug) <> ''),
  CONSTRAINT chk_productoras_nombre CHECK (btrim(nombre) <> '')
);

CREATE TABLE coberturas_evento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id uuid NOT NULL
    REFERENCES eventos(id)
    ON DELETE CASCADE,
  productora_id uuid NOT NULL
    REFERENCES productoras(id)
    ON DELETE RESTRICT,
  plataforma plataforma_cobertura NOT NULL,
  tipo_cobertura tipo_cobertura NOT NULL,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_coberturas_evento_url CHECK (btrim(url) <> ''),
  CONSTRAINT uq_coberturas_evento_4key UNIQUE (
    evento_id,
    productora_id,
    plataforma,
    tipo_cobertura
  )
);

CREATE INDEX idx_coberturas_evento_evento_id
  ON coberturas_evento (evento_id);

CREATE INDEX idx_coberturas_evento_productora_id
  ON coberturas_evento (productora_id);

CREATE INDEX idx_coberturas_evento_en_vivo
  ON coberturas_evento (evento_id)
  WHERE tipo_cobertura = 'EN_VIVO';
