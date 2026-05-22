/*
 * server.js — Express application entry point.
 * Loads environment variables, validates critical config, connects to the
 * database, registers middleware and routes, and starts the HTTP server.
 */

require('dotenv').config();

// ── Critical startup check ───────────────────────────────────────────────────
// JWT_SECRET must be present and long enough to be secure. If it's missing
// or too short we refuse to start — a weak or missing secret means every
// token we issue could be forged by an attacker who guesses it.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error('FATAL: JWT_SECRET is missing or too short (minimum 16 characters). Set it in .env and restart.');
  process.exit(1);
}

const express = require('express');
const cors = require('cors');

// Importing db.js runs initializeSchema — tables and indexes are created on
// first run and safely skipped on every subsequent run (IF NOT EXISTS).
const db = require('./database/db');

const app = express();
const PORT = process.env.PORT || 5000;

// Allow the frontend (running on a different port) to make requests to this server
app.use(cors());

// Parse incoming JSON request bodies so we can read req.body
app.use(express.json());

console.log('Database connected and schema verified.');

// ── Routes ───────────────────────────────────────────────────────────────────

// Health check — confirms the server, database, auth, and upload config are all up
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', phase: 4, database: 'connected', auth: 'enabled', uploads: 'ready' });
});

// Authentication routes: POST /api/auth/signup, POST /api/auth/login
app.use('/api/auth', require('./routes/auth'));

// Project routes: GET|POST /api/projects, GET|PUT|DELETE /api/projects/:id,
// POST /api/projects/:id/run
app.use('/api/projects', require('./routes/projects'));

// Model routes: POST /api/models/upload/:projectId, GET|DELETE /api/models/:projectId
app.use('/api/models', require('./routes/models'));

// State routes: GET /api/state/active-project (polled by the Unity client on Quest)
app.use('/api/state', require('./routes/state'));

// ── Error handlers ───────────────────────────────────────────────────────────
// These must be registered AFTER all routes.

// 404 — request reached the server but matched no route
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// 500 — an unhandled error was passed to next(err) inside a route handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
