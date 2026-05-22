/*
 * db.js — SQLite database connection and schema initialization.
 *
 * Data model:
 *   users            — registered accounts with hashed passwords.
 *   projects         — owned by a user (user_id FK). Cascades on user delete.
 *   models           — at most one per project (UNIQUE on project_id).
 *                      Cascades on project delete.
 *   active_projects  — tracks which project each user has "selected to run"
 *                      on the Quest 2. One row per user, upserted on each Run
 *                      click. Unity polls this every ~2 seconds.
 *
 * Foreign keys are explicitly enabled because SQLite disables them by default.
 * The updated_at trigger keeps project edit timestamps accurate.
 *
 * better-sqlite3 uses a synchronous API — queries return results directly,
 * no callbacks or promises needed. This keeps route handlers simple and readable.
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// The database file lives alongside this module in /backend/database/app.db
const DB_DIR = __dirname;
const DB_PATH = path.join(DB_DIR, 'app.db');

// Ensure the directory exists before opening the database
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

// Open the database connection.
// verbose logs every SQL statement to the console during development — very
// helpful for seeing exactly what queries are running without a separate tool.
const db = new Database(DB_PATH, {
  verbose: process.env.NODE_ENV !== 'production' ? console.log : null,
});

// SQLite disables foreign key enforcement by default on every new connection.
// Without this pragma, ON DELETE CASCADE silently does nothing — rows that
// should be deleted are left behind, causing orphaned data.
db.pragma('foreign_keys = ON');

/*
 * initializeSchema — creates all tables, indexes, and triggers if they don't
 * already exist. The IF NOT EXISTS guard makes this safe to call on every
 * startup:
 *   - First run:  creates everything from scratch.
 *   - Later runs: skips creation, leaves existing data untouched.
 *
 * db.exec() accepts a multi-statement SQL string and runs each statement in
 * sequence — ideal for schema setup where we don't need to read any results.
 */
function initializeSchema(database) {
  database.exec(`
    -- users: registered accounts. password_hash stores the bcrypt hash, never plaintext.
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      username      TEXT    UNIQUE NOT NULL,
      email         TEXT    UNIQUE NOT NULL,
      password_hash TEXT    NOT NULL,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- projects: each project belongs to one user. Deleting a user deletes all their projects.
    CREATE TABLE IF NOT EXISTS projects (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL,
      name        TEXT    NOT NULL,
      description TEXT,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- models: at most one 3D model file per project (UNIQUE on project_id).
    -- Deleting a project deletes its model record.
    CREATE TABLE IF NOT EXISTS models (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id        INTEGER NOT NULL UNIQUE,
      original_filename TEXT    NOT NULL,
      stored_filename   TEXT    NOT NULL,
      file_extension    TEXT    NOT NULL,
      file_path         TEXT    NOT NULL,
      file_size         INTEGER NOT NULL,
      uploaded_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- active_projects: which project each user has currently "selected to run" on the Quest.
    -- One row per user. Upserted when the user clicks the Run button on the website.
    -- Both foreign keys cascade so this table never holds stale references.
    CREATE TABLE IF NOT EXISTS active_projects (
      user_id    INTEGER PRIMARY KEY,
      project_id INTEGER NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- Speeds up "get all projects for user X" — the most common query in the app
    CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

    -- Explicit index on project_id; the UNIQUE constraint creates one implicitly,
    -- but naming it makes the intent clear when reading the schema
    CREATE INDEX IF NOT EXISTS idx_models_project_id ON models(project_id);

    -- SQLite does not auto-update timestamp columns when a row changes.
    -- This trigger fires after every UPDATE on projects and sets updated_at to now.
    CREATE TRIGGER IF NOT EXISTS trg_projects_updated_at
      AFTER UPDATE ON projects
      FOR EACH ROW
    BEGIN
      UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END;
  `);
}

initializeSchema(db);

// Export the single shared db instance — all other modules import this directly.
// Because better-sqlite3 is synchronous, there's no connection pool or async
// setup needed. One instance is shared safely for the lifetime of the process.
module.exports = db;
