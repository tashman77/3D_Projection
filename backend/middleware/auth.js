/*
 * middleware/auth.js — JWT authentication middleware.
 *
 * This middleware protects routes that require a logged-in user.
 * It reads the JWT from the Authorization header, verifies it, and
 * attaches the decoded user payload to req.user so downstream route
 * handlers can access the logged-in user's id, username, and email
 * without decoding the token themselves.
 *
 * Expected header format:
 *   Authorization: Bearer <token>
 *
 * Why we attach to req.user:
 *   Route handlers need to know who is making the request (e.g. to fetch
 *   only that user's projects). Attaching the payload here means every
 *   protected route gets req.user.id for free without repeating token logic.
 *
 * Why we return generic error messages:
 *   Telling a caller whether their token was expired vs malformed vs forged
 *   gives attackers useful information. One generic message covers all cases.
 */

const jwt = require('jsonwebtoken');

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];

  // Header must be present and follow the "Bearer <token>" format
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = authHeader.slice(7); // Remove "Bearer " prefix (7 characters)

  try {
    // verify() throws if the token is expired, tampered with, or signed with
    // a different secret — all of those cases are caught below
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Attach the payload so route handlers can read req.user.id, req.user.email, etc.
    req.user = decoded;
    next();
  } catch (err) {
    // Do NOT pass the real error message to the client — it could reveal
    // whether the token was expired, malformed, or signed with the wrong key
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = authenticateToken;
