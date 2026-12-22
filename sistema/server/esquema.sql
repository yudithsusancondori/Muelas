CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TABLE IF NOT EXISTS usuarios (
  id            SERIAL PRIMARY KEY,
  nombre        TEXT NOT NULL,
  apellido      TEXT NOT NULL,
  documento     TEXT UNIQUE,
  email         TEXT UNIQUE,
  telefono      TEXT,
  clave_hash    TEXT,
  rol           TEXT NOT NULL DEFAULT 'paciente' CHECK (rol IN ('paciente','doctor','secretaria','admin')),
  activo        BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en     TIMESTAMP NOT NULL DEFAULT LOCALTIMESTAMP
);

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash  TEXT PRIMARY KEY,
  usuario_id  INT NOT NULL REFERENCES usuarios ON DELETE CASCADE,
  expira      TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS doctores (
  usuario_id    INT PRIMARY KEY REFERENCES usuarios ON DELETE CASCADE,
  especialidad  TEXT NOT NULL DEFAULT 'Odontología general',
  biografia     TEXT NOT NULL DEFAULT '',
  colegiatura   TEXT NOT NULL DEFAULT '',
  color         TEXT NOT NULL DEFAULT '#1f7a6c'
);

CREATE TABLE IF NOT EXISTS horarios (
  id          SERIAL PRIMARY KEY,
  doctor_id   INT NOT NULL REFERENCES doctores ON DELETE CASCADE,
  dia         INT NOT NULL CHECK (dia BETWEEN 0 AND 6),
  inicio      TIME NOT NULL,
  fin         TIME NOT NULL,
  CHECK (fin > inicio)
);

CREATE TABLE IF NOT EXISTS bloqueos (
  id          SERIAL PRIMARY KEY,
  doctor_id   INT NOT NULL REFERENCES doctores ON DELETE CASCADE,
  fecha       DATE NOT NULL,
  motivo      TEXT NOT NULL DEFAULT '',
  UNIQUE (doctor_id, fecha)
);

CREATE TABLE IF NOT EXISTS servicios (
  id            SERIAL PRIMARY KEY,
  nombre        TEXT NOT NULL,
  descripcion   TEXT NOT NULL DEFAULT '',
  duracion      INT NOT NULL DEFAULT 30 CHECK (duracion BETWEEN 15 AND 240),
  precio        NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (precio >= 0),
  activo        BOOLEAN NOT NULL DEFAULT TRUE,
  orden         INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS citas (
  id            SERIAL PRIMARY KEY,
  paciente_id   INT NOT NULL REFERENCES usuarios,
  doctor_id     INT NOT NULL REFERENCES doctores,
  servicio_id   INT NOT NULL REFERENCES servicios,
  fecha         DATE NOT NULL,
  inicio        TIME NOT NULL,
  fin           TIME NOT NULL,
  estado        TEXT NOT NULL DEFAULT 'pendiente'
                CHECK (estado IN ('pendiente','confirmada','en_sala','atendida','cancelada','no_asistio')),
  motivo        TEXT NOT NULL DEFAULT '',
  precio        NUMERIC(10,2) NOT NULL DEFAULT 0,
  notas         TEXT NOT NULL DEFAULT '',
  indicaciones  TEXT NOT NULL DEFAULT '',
  creado_por    INT REFERENCES usuarios,
  creado_en     TIMESTAMP NOT NULL DEFAULT LOCALTIMESTAMP,
  CHECK (fin > inicio),
  -- La base de datos impide que un doctor tenga dos citas cruzadas
  CONSTRAINT citas_sin_cruce EXCLUDE USING gist (
    doctor_id WITH =, tsrange(fecha + inicio, fecha + fin) WITH &&
  ) WHERE (estado <> 'cancelada')
);
CREATE INDEX IF NOT EXISTS citas_fecha ON citas (fecha, doctor_id);
CREATE INDEX IF NOT EXISTS citas_paciente ON citas (paciente_id);

CREATE TABLE IF NOT EXISTS recordatorios (
  id           SERIAL PRIMARY KEY,
  doctor_id    INT NOT NULL REFERENCES doctores ON DELETE CASCADE,
  cita_id      INT REFERENCES citas ON DELETE CASCADE,
  mensaje      TEXT NOT NULL,
  recordar_en  TIMESTAMP NOT NULL,
  visto        BOOLEAN NOT NULL DEFAULT FALSE,
  creado_por   INT REFERENCES usuarios,
  creado_en    TIMESTAMP NOT NULL DEFAULT LOCALTIMESTAMP
);
CREATE INDEX IF NOT EXISTS recordatorios_doctor ON recordatorios (doctor_id, visto, recordar_en);

CREATE TABLE IF NOT EXISTS odontograma (
  paciente_id  INT NOT NULL REFERENCES usuarios ON DELETE CASCADE,
  pieza        INT NOT NULL CHECK (pieza / 10 BETWEEN 1 AND 4 AND pieza % 10 BETWEEN 1 AND 8),
  estado       TEXT NOT NULL CHECK (estado IN ('caries','restaurado','corona','endodoncia','ausente')),
  nota         TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (paciente_id, pieza)
);

CREATE TABLE IF NOT EXISTS configuracion (clave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '');

CREATE TABLE IF NOT EXISTS preguntas (
  id SERIAL PRIMARY KEY, pregunta TEXT NOT NULL, respuesta TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS testimonios (
  id SERIAL PRIMARY KEY, autor TEXT NOT NULL, texto TEXT NOT NULL
);
