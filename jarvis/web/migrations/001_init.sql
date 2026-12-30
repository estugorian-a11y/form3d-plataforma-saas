CREATE TABLE memories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('note', 'fact')),
  source      text NOT NULL CHECK (source IN ('user', 'assistant')),
  content     text NOT NULL,
  -- Sin tildes ni mayúsculas, para que "cumpleanos" encuentre "cumpleaños".
  normalized  text NOT NULL,
  search      tsvector GENERATED ALWAYS AS (to_tsvector('spanish', normalized)) STORED,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
-- Evita guardar dos veces lo mismo. Con md5, porque un índice no admite textos largos.
CREATE UNIQUE INDEX memories_unique ON memories (md5(normalized));
CREATE INDEX memories_search ON memories USING gin (search);

CREATE TABLE messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  role        text NOT NULL CHECK (role IN ('user', 'assistant')),
  content     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Una sola fila: la app tiene un solo propietario.
CREATE TABLE settings (
  id    boolean PRIMARY KEY DEFAULT true CHECK (id),
  data  jsonb NOT NULL
);
