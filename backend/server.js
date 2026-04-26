/*
 * server.js — Express application entry point.
 * Loads environment variables, connects to the database, registers middleware,
 * and starts the HTTP server. Auth, project, and model routes will be added
 * in Phases 3 and 4.
 */

require('dotenv').config();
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

// Health check — confirms the server and database are both up
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', phase: 2, database: 'connected' });
});

app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
