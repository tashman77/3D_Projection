/*
 * routes/state.js — runtime app state queried by the Unity client.
 *
 * GET /api/state/active-project — what project is the logged-in user
 *   currently "running"? Unity polls this every ~2 seconds to detect when
 *   the user clicks the Run button on the website.
 *
 * The active project is set by POST /api/projects/:id/run (see routes/projects.js).
 *
 * IMPORTANT: For the Quest 2 to see the same active project the website set,
 * the Unity BackendClient and the website MUST be logged in as the SAME user.
 * Active projects are scoped per-user.
 */

const express = require('express');
const db = require('../database/db');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Apply JWT authentication to every route in this file
router.use(authenticateToken);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/state/active-project — return the active project ID for the user.
// ─────────────────────────────────────────────────────────────────────────────
// Returns { "projectId": <number> } if a project is set,
// or       { "projectId": null }    if nothing is active yet.
//
// Unity treats null/0 as "no active project, do nothing".
router.get('/active-project', (req, res, next) => {
  try {
    const row = db.prepare(
      'SELECT project_id FROM active_projects WHERE user_id = ?'
    ).get(req.user.id);

    return res.status(200).json({
      projectId: row ? row.project_id : null,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
