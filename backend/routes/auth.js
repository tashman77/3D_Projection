/*
 * routes/auth.js — Authentication routes: signup and login.
 *
 * Endpoints:
 *   POST /api/auth/signup  — create a new account, return JWT
 *   POST /api/auth/login   — verify credentials, return JWT
 *
 * Auth flow:
 *   1. Client sends credentials (email + password) to signup or login.
 *   2. Server validates input, checks the database, hashes the password.
 *   3. Server signs a JWT containing { id, username, email } and returns it.
 *   4. Client stores the JWT (Phase 5 uses localStorage).
 *   5. On subsequent requests, client sends the JWT in the Authorization header:
 *        Authorization: Bearer <token>
 *   6. The authenticateToken middleware (middleware/auth.js) verifies the token
 *      and attaches req.user before the route handler runs.
 */

const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../database/db');

const router = express.Router();

// Regex for basic email validation — ensures the format has text@text.text
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Username rules: 3–30 characters, letters/numbers/underscores only
const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,30}$/;

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/signup
// ─────────────────────────────────────────────────────────────────────────────
router.post('/signup', async (req, res, next) => {
  try {
    const { username, email, password } = req.body;

    // ── Input validation ────────────────────────────────────────────────────
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }
    if (typeof username !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    if (!USERNAME_REGEX.test(username)) {
      return res.status(400).json({ error: 'Username must be 3-30 characters and contain only letters, numbers, and underscores' });
    }

    // ── Duplicate check ─────────────────────────────────────────────────────
    // One query covers both username and email conflicts; avoids two round-trips
    const existingUser = db.prepare(
      'SELECT id FROM users WHERE email = ? OR username = ?'
    ).get(email, username);

    if (existingUser) {
      return res.status(409).json({ error: 'Username or email already in use' });
    }

    // ── Password hashing ────────────────────────────────────────────────────
    // bcrypt.hash() generates a random salt internally and applies it during
    // hashing, so two calls with the same password produce different hashes.
    // Salt rounds = 10: each additional round doubles the computation time.
    // 10 rounds takes ~100ms on modern hardware — slow enough to resist brute
    // force attacks, fast enough to not frustrate users on signup.
    const hashedPassword = await bcrypt.hash(password, 10);

    // ── Insert user ─────────────────────────────────────────────────────────
    const insertResult = db.prepare(
      'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
    ).run(username, email, hashedPassword);

    const newUserId = insertResult.lastInsertRowid;

    // ── Issue JWT ───────────────────────────────────────────────────────────
    // Payload contains only the fields route handlers need to identify the user.
    // We never include password_hash in a token — it would be transmitted with
    // every request and exposed to any party that decodes the token.
    // 7-day expiry balances security (short-lived tokens limit damage if leaked)
    // with convenience (users don't need to log in every day).
    const tokenPayload = { id: newUserId, username, email };
    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: '7d' });

    return res.status(201).json({
      token,
      user: { id: newUserId, username, email },
    });
  } catch (err) {
    next(err); // Passes to the global 500 handler in server.js
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // ── Input validation ────────────────────────────────────────────────────
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // ── Lookup user ─────────────────────────────────────────────────────────
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

    // ── Credential check ────────────────────────────────────────────────────
    // IMPORTANT: We return the SAME error whether the email doesn't exist OR
    // the password is wrong. Returning different messages (e.g. "email not
    // found" vs "wrong password") would let attackers enumerate valid emails
    // by watching which error they get — a user enumeration attack.
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      // Same error as "user not found" — intentionally identical
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // ── Issue JWT ───────────────────────────────────────────────────────────
    // Same payload shape as signup so the client can treat both responses
    // identically. Never include password_hash in the payload.
    const tokenPayload = { id: user.id, username: user.username, email: user.email };
    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: '7d' });

    return res.status(200).json({
      token,
      user: { id: user.id, username: user.username, email: user.email },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
