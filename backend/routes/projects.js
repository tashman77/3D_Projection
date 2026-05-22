/*
 * routes/projects.js — CRUD operations on projects, scoped to the authenticated user.
 *
 * Every route requires a valid JWT (enforced by authenticateToken middleware).
 * Every route verifies project.user_id === req.user.id BEFORE responding,
 * to ensure users can never see or modify projects they don't own.
 *
 * 404 is returned (instead of 403) when a user requests another user's project,
 * to avoid leaking the existence of unrelated resources.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../database/db');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Apply JWT authentication to every route in this file
router.use(authenticateToken);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/projects — list all projects for the logged-in user
// ─────────────────────────────────────────────────────────────────────────────
router.get('/', (req, res, next) => {
  try {
    const projects = db.prepare(`
      SELECT p.id, p.name, p.description, p.created_at, p.updated_at,
             CASE WHEN m.id IS NOT NULL THEN 1 ELSE 0 END AS has_model
      FROM projects p
      LEFT JOIN models m ON m.project_id = p.id
      WHERE p.user_id = ?
      ORDER BY p.updated_at DESC
    `).all(req.user.id);

    // SQLite returns integers (0/1) for CASE expressions — convert to real booleans
    const result = projects.map(p => ({ ...p, has_model: p.has_model === 1 }));

    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/projects/:id — get one project with its model metadata
// ─────────────────────────────────────────────────────────────────────────────
router.get('/:id', (req, res, next) => {
  try {
    // Verify the requested project belongs to the authenticated user.
    const project = db.prepare(
      'SELECT * FROM projects WHERE id = ? AND user_id = ?'
    ).get(req.params.id, req.user.id);

    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Fetch linked model — null if none exists yet
    const modelRow = db.prepare(
      'SELECT id, original_filename, file_extension, file_size, uploaded_at FROM models WHERE project_id = ?'
    ).get(req.params.id);

    return res.status(200).json({ ...project, model: modelRow || null });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/projects — create a new project
// ─────────────────────────────────────────────────────────────────────────────
router.post('/', (req, res, next) => {
  try {
    const { name, description = '' } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: 'Project name is required' });
    }
    if (name.trim().length > 100) {
      return res.status(400).json({ error: 'Project name must be 100 characters or fewer' });
    }
    if (typeof description !== 'string' && description !== null && description !== undefined) {
      return res.status(400).json({ error: 'Description must be a string' });
    }
    if (description && description.length > 1000) {
      return res.status(400).json({ error: 'Description must be 1000 characters or fewer' });
    }

    const insertResult = db.prepare(
      'INSERT INTO projects (user_id, name, description) VALUES (?, ?, ?)'
    ).run(req.user.id, name.trim(), description || null);

    const newProject = db.prepare(
      'SELECT * FROM projects WHERE id = ?'
    ).get(insertResult.lastInsertRowid);

    return res.status(201).json({ ...newProject, has_model: false });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/projects/:id/run — mark this project as the user's active project.
// ─────────────────────────────────────────────────────────────────────────────
// The Unity app on the Quest 2 is polling GET /api/state/active-project. When
// this route writes a new row, the Quest picks it up on the next poll and
// loads the project's 3D model.
//
// We reject if the project has no uploaded model — there'd be nothing to show.
router.post('/:id/run', (req, res, next) => {
  try {
    // Verify the requested project belongs to the authenticated user.
    const project = db.prepare(
      'SELECT id, name FROM projects WHERE id = ? AND user_id = ?'
    ).get(req.params.id, req.user.id);

    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Refuse to "run" a project that has no model — there'd be nothing to display.
    const model = db.prepare(
      'SELECT id FROM models WHERE project_id = ?'
    ).get(req.params.id);

    if (!model) {
      return res.status(400).json({
        error: 'This project has no uploaded 3D model. Upload one first.',
      });
    }

    // Upsert into active_projects: one row per user, replaced on each Run click.
    // The ON CONFLICT clause is the SQLite "upsert" syntax — INSERT, or if the
    // user_id primary key already has a row, UPDATE it instead.
    db.prepare(`
      INSERT INTO active_projects (user_id, project_id, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        project_id = excluded.project_id,
        updated_at = CURRENT_TIMESTAMP
    `).run(req.user.id, req.params.id);

    return res.status(200).json({
      message: `Project "${project.name}" is now active on the Quest.`,
      projectId: parseInt(req.params.id, 10),
    });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/projects/:id — rename / redescribe a project
// ─────────────────────────────────────────────────────────────────────────────
router.put('/:id', (req, res, next) => {
  try {
    // Verify the requested project belongs to the authenticated user.
    const project = db.prepare(
      'SELECT * FROM projects WHERE id = ? AND user_id = ?'
    ).get(req.params.id, req.user.id);

    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { name, description = '' } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: 'Project name is required' });
    }
    if (name.trim().length > 100) {
      return res.status(400).json({ error: 'Project name must be 100 characters or fewer' });
    }
    if (description && description.length > 1000) {
      return res.status(400).json({ error: 'Description must be 1000 characters or fewer' });
    }

    db.prepare(
      'UPDATE projects SET name = ?, description = ? WHERE id = ?'
    ).run(name.trim(), description || null, req.params.id);

    // The Phase 2 trigger updates updated_at automatically on every UPDATE
    const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);

    return res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/projects/:id — delete a project and its model file from disk
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/:id', (req, res, next) => {
  try {
    // Verify the requested project belongs to the authenticated user.
    const project = db.prepare(
      'SELECT * FROM projects WHERE id = ? AND user_id = ?'
    ).get(req.params.id, req.user.id);

    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Fetch any linked model file path BEFORE deleting — the cascade will
    // remove the model row when the project is deleted, so we must grab
    // the file path now while the row still exists.
    const existingModel = db.prepare(
      'SELECT file_path FROM models WHERE project_id = ?'
    ).get(req.params.id);

    // Delete the project row — cascade removes the model row AND the
    // active_projects row automatically.
    db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id);

    // If a model file was linked, remove it from disk.
    // The DB row is already gone via cascade, so even if the file delete fails
    // the database is consistent. Log a warning but still return success.
    if (existingModel) {
      const absolutePath = path.join(__dirname, '..', existingModel.file_path);
      try {
        fs.unlinkSync(absolutePath);
      } catch (fileErr) {
        console.warn(`Warning: could not delete model file ${absolutePath}:`, fileErr.message);
      }
    }

    return res.status(200).json({ message: 'Project deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
