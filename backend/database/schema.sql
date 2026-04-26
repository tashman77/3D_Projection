-- schema.sql — Human-readable reference for the full database schema.
-- This file is NOT executed directly. The equivalent CREATE TABLE IF NOT EXISTS
-- statements live in db.js and run automatically on server startup.
-- Keep this file in sync with db.js whenever the schema changes.

-- ─────────────────────────────────────────────────────────────────────────────
-- users — one row per registered account. Passwords are stored as bcrypt hashes,
--         never as plaintext. username and email must both be unique across all users.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    UNIQUE NOT NULL,
  email         TEXT    UNIQUE NOT NULL,
  password_hash TEXT    NOT NULL,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─────────────────────────────────────────────────────────────────────────────
-- projects — each project belongs to exactly one user (user_id FK).
--            Deleting a user automatically deletes all of their projects (CASCADE).
--            updated_at is kept current by the trigger below.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS projects (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL,
  name        TEXT    NOT NULL,
  description TEXT,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ─────────────────────────────────────────────────────────────────────────────
-- models — at most ONE 3D model file per project (enforced by UNIQUE on project_id).
--          Stores both the user-facing filename and the UUID-based name used on disk.
--          Deleting a project automatically deletes its model record (CASCADE).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS models (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id        INTEGER NOT NULL UNIQUE,
  original_filename TEXT    NOT NULL,   -- e.g. "building.glb"   (shown to the user)
  stored_filename   TEXT    NOT NULL,   -- e.g. "uuid-v4.glb"    (actual file on disk)
  file_extension    TEXT    NOT NULL,   -- one of: 'glb', 'gltf', 'fbx'
  file_path         TEXT    NOT NULL,   -- relative path from backend root, e.g. "uploads/uuid-v4.glb"
  file_size         INTEGER NOT NULL,   -- size in bytes
  uploaded_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────────

-- Speeds up "get all projects for user X" — the most common dashboard query
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

-- Explicit index on project_id even though the UNIQUE constraint already creates
-- an implicit index — makes the intent clear when reading the schema
CREATE INDEX IF NOT EXISTS idx_models_project_id ON models(project_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Triggers
-- ─────────────────────────────────────────────────────────────────────────────

-- SQLite does not automatically update timestamp columns when a row is modified.
-- This trigger fires after every UPDATE on the projects table and sets
-- updated_at to the current time for the row that was just changed.
CREATE TRIGGER IF NOT EXISTS trg_projects_updated_at
  AFTER UPDATE ON projects
  FOR EACH ROW
BEGIN
  UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;
