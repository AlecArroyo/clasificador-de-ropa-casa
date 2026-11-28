-- Tabla de propietarios con ID autoincremental
CREATE TABLE IF NOT EXISTS owners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

-- Propietarios iniciales
INSERT OR IGNORE INTO owners (name) VALUES ('Alec'), ('Andhy');

-- Tabla principal de prendas referenciando a owners(id)
CREATE TABLE IF NOT EXISTS garments (
  id TEXT PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  data_url TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_garments_owner_id ON garments (owner_id);
CREATE INDEX IF NOT EXISTS idx_garments_created_at ON garments (created_at DESC);
