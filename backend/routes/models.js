/*
 * routes/models.js — 3D model file upload, retrieval, and deletion.
 *
 * Every route requires a valid JWT (enforced by authenticateToken middleware).
 * Every route verifies project ownership before touching any model data.
 *
 * One model per project maximum — enforced by a UNIQUE constraint on
 * models.project_id at the database level. Uploading to a project that
 * already has a model replaces the old file and row.
 *
 * Files are stored in /backend/uploads with UUID-based names.
 * The DB cascade only removes rows — file deletion must be done manually here.
 *
 * Allowed file extensions: .glb, .gltf, .fbx
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { randomUUID } = require('crypto');
const db = require('../database/db');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Apply JWT authentication to every route in this file
router.use(authenticateToken);

// ─────────────────────────────────────────────────────────────────────────────
// Multer configuration
// ─────────────────────────────────────────────────────────────────────────────

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const ALLOWED_EXTENSIONS = ['.glb', '.gltf', '.fbx']; // EDIT HERE — must match frontend/src/config.js

// Ensure the uploads directory exists when this module first loads
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),

  filename: (req, file, cb) => {
    // Use a UUID for the stored filename so two users uploading "building.glb"
    // never overwrite each other's file. The original filename is saved in the
    // database separately so users see a friendly name, not a UUID.
    const ext = path.extname(file.originalname).toLowerCase(); // lowercase for consistency
    cb(null, `${randomUUID()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_EXTENSIONS.includes(ext)) {
    cb(null, true);
  } else {
    // Use a recognisable string so the route-level error handler can distinguish
    // this from an unexpected system error and return a clean 400 response.
    cb(new Error('INVALID_FILE_TYPE'));
  }
};

const upload = multer({ storage, fileFilter });

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/models/upload/:projectId — upload (or replace) a 3D model
// ─────────────────────────────────────────────────────────────────────────────
router.post('/upload/:projectId', upload.single('model'), async (req, res, next) => {
  try {
    // Verify the requested project belongs to the authenticated user.
    const project = db.prepare(
      'SELECT id FROM projects WHERE id = ? AND user_id = ?'
    ).get(req.params.projectId, req.user.id);

    if (!project) {
      // Multer already saved the file — delete it to avoid orphaned uploads
      if (req.file) {
        try { fs.unlinkSync(req.file.path); } catch (e) { /* best-effort */ }
      }
      return res.status(404).json({ error: 'Project not found' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // ── Replace existing model if one is already linked ─────────────────────
    const existingModel = db.prepare(
      'SELECT id, stored_filename FROM models WHERE project_id = ?'
    ).get(req.params.projectId);

    if (existingModel) {
      // Delete the old file from disk before inserting the new row
      const oldFilePath = path.join(UPLOAD_DIR, existingModel.stored_filename);
      try {
        fs.unlinkSync(oldFilePath);
      } catch (fileErr) {
        console.warn(`Warning: could not delete old model file ${oldFilePath}:`, fileErr.message);
      }
      db.prepare('DELETE FROM models WHERE id = ?').run(existingModel.id);
    }

    // ── Insert new model row ─────────────────────────────────────────────────
    const fileExtension = path.extname(req.file.originalname).toLowerCase().slice(1); // e.g. "glb"

    const insertResult = db.prepare(`
      INSERT INTO models
        (project_id, original_filename, stored_filename, file_extension, file_path, file_size)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      req.params.projectId,
      req.file.originalname,
      req.file.filename,                     // UUID filename set by multer
      fileExtension,
      `uploads/${req.file.filename}`,        // relative path from backend root
      req.file.size
    );

    // Touch the project's updated_at so the dashboard shows the upload time
    db.prepare(
      'UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).run(req.params.projectId);

    const newModel = db.prepare(
      'SELECT id, original_filename, file_extension, file_size, uploaded_at FROM models WHERE id = ?'
    ).get(insertResult.lastInsertRowid);

    return res.status(201).json(newModel);
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/models/:projectId — get model metadata for a project
// ─────────────────────────────────────────────────────────────────────────────
router.get('/:projectId', (req, res, next) => {
  try {
    // Verify the requested project belongs to the authenticated user.
    const project = db.prepare(
      'SELECT id FROM projects WHERE id = ? AND user_id = ?'
    ).get(req.params.projectId, req.user.id);

    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Return only user-safe fields — stored_filename and file_path are internal
    const model = db.prepare(
      'SELECT id, original_filename, file_extension, file_size, uploaded_at FROM models WHERE project_id = ?'
    ).get(req.params.projectId);

    if (!model) return res.status(404).json({ error: 'No model uploaded for this project' });

    return res.status(200).json(model);
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/models/:projectId/file — stream the actual 3D model BINARY to the client
// ─────────────────────────────────────────────────────────────────────────────
// This is what Unity calls to download the .glb/.gltf bytes after the user
// picks a project. We verify ownership the same way as every other route, then
// stream the file from the uploads/ directory using res.sendFile.
//
// res.sendFile sets Content-Length and handles streaming for us — this is the
// right choice for binary downloads because it avoids loading the entire file
// into memory before sending.
router.get('/:projectId/file', (req, res, next) => {
  try {
    // Verify the requested project belongs to the authenticated user.
    const project = db.prepare(
      'SELECT id FROM projects WHERE id = ? AND user_id = ?'
    ).get(req.params.projectId, req.user.id);

    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Look up the stored filename so we know which file on disk to send.
    // We need stored_filename (the UUID name on disk) and original_filename
    // (the name we want to suggest to the client when saving).
    const model = db.prepare(
      'SELECT stored_filename, original_filename, file_extension FROM models WHERE project_id = ?'
    ).get(req.params.projectId);

    if (!model) return res.status(404).json({ error: 'No model uploaded for this project' });

    const absolutePath = path.join(UPLOAD_DIR, model.stored_filename);

    // Belt-and-braces: confirm the file actually exists on disk before trying
    // to send it. If somebody deleted the file manually, we want to return a
    // clean 404 instead of a 500 from sendFile failing.
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ error: 'Model file missing on server' });
    }

    // Pick the correct MIME type so clients (especially browsers) handle the
    // file correctly. .glb is binary, .gltf is JSON. Unity doesn't strictly
    // care about the type, but setting it correctly is good practice.
    const contentType = model.file_extension === 'glb'
      ? 'model/gltf-binary'
      : 'model/gltf+json';

    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${model.original_filename}"`
    );

    return res.sendFile(absolutePath);
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/models/:projectId — delete the model for a project
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/:projectId', (req, res, next) => {
  try {
    // Verify the requested project belongs to the authenticated user.
    const project = db.prepare(
      'SELECT id FROM projects WHERE id = ? AND user_id = ?'
    ).get(req.params.projectId, req.user.id);

    if (!project) return res.status(404).json({ error: 'Project not found' });

    const existingModel = db.prepare(
      'SELECT id, stored_filename FROM models WHERE project_id = ?'
    ).get(req.params.projectId);

    if (!existingModel) return res.status(404).json({ error: 'No model to delete' });

    // Delete the file from disk first. If the file is already gone (e.g. someone
    // deleted it manually), log a warning but continue — the DB row still needs
    // to be removed to keep state consistent.
    const modelFilePath = path.join(UPLOAD_DIR, existingModel.stored_filename);
    try {
      fs.unlinkSync(modelFilePath);
    } catch (fileErr) {
      console.warn(`Warning: could not delete model file ${modelFilePath}:`, fileErr.message);
    }

    db.prepare('DELETE FROM models WHERE id = ?').run(existingModel.id);

    // Touch updated_at so the project list reflects the change
    db.prepare(
      'UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).run(req.params.projectId);

    return res.status(200).json({ message: 'Model deleted' });
  } catch (err) {
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Multer-specific error handler for this router
// ─────────────────────────────────────────────────────────────────────────────
// This must be registered AFTER all routes so it only catches errors from above.
router.use((err, req, res, next) => {
  if (err.message === 'INVALID_FILE_TYPE') {
    return res.status(400).json({ error: 'Only .glb, .gltf, and .fbx files are allowed' });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  next(err); // Pass unexpected errors to the global 500 handler in server.js
});

module.exports = router;