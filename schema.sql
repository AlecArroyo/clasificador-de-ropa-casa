-- Tabla principal para el catálogo compartido de prendas (Alec vs. Andhy)
CREATE TABLE IF NOT EXISTS garments (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL CHECK (owner IN ('Alec', 'Andhy')),
  data_url TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_garments_created_at ON garments (created_at DESC);
