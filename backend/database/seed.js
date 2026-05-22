/*
 * seed.js — development seed script for manual testing.
 * Clears all tables and inserts known dummy data so the database is always
 * in a predictable state for testing. Safe to run multiple times.
 *
 * Run with:  npm run seed  (from /backend)
 */

// ═══════════════════════════════════════════════════════════
// EDIT HERE — change these before the demo if needed.
// Run `npm run seed` from /backend after editing.
// ═══════════════════════════════════════════════════════════
const DEMO_USERS = [
  { username: 'alice', email: 'alice@test.com', password: 'password123' },
  { username: 'bob',   email: 'bob@test.com',   password: 'password123' },
];
const DEMO_PROJECTS = [
  { user: 'alice', name: 'City Hall Projection',  description: 'Annual light show mapped to the city hall facade.' },
  { user: 'alice', name: 'Museum Entrance',        description: 'Welcome display for the natural history museum.' },
  { user: 'bob',   name: 'Concert Stage',          description: null },
];
// ═══════════════════════════════════════════════════════════

const bcrypt = require('bcrypt');
const db = require('./db');

// ── Clear existing data ──────────────────────────────────────────────────────
// Delete in child-first order so foreign key constraints are satisfied.
db.prepare('DELETE FROM models').run();
db.prepare('DELETE FROM projects').run();
db.prepare('DELETE FROM users').run();

// ── Insert users ─────────────────────────────────────────────────────────────
const insertUserStmt = db.prepare(`
  INSERT INTO users (username, email, password_hash)
  VALUES (@username, @email, @passwordHash)
`);

// hashSync() is synchronous — fine for a one-time seed script.
// Salt rounds = 10 matches what the signup route uses.
const insertedUsers = {};
for (const u of DEMO_USERS) {
  const result = insertUserStmt.run({
    username:     u.username,
    email:        u.email,
    passwordHash: bcrypt.hashSync(u.password, 10),
  });
  insertedUsers[u.username] = result.lastInsertRowid;
}

// ── Insert projects ───────────────────────────────────────────────────────────
const insertProjectStmt = db.prepare(`
  INSERT INTO projects (user_id, name, description)
  VALUES (@userId, @name, @description)
`);

const insertedProjectIds = [];
for (const p of DEMO_PROJECTS) {
  const result = insertProjectStmt.run({
    userId:      insertedUsers[p.user],
    name:        p.name,
    description: p.description,
  });
  insertedProjectIds.push(result.lastInsertRowid);
}

// ── Print summary ─────────────────────────────────────────────────────────────
console.log('\n--- Seed complete ---');
console.log(`Users inserted:    ${DEMO_USERS.length}`);
console.log(`Projects inserted: ${DEMO_PROJECTS.length}`);
console.log(`Models inserted:   0  (use the upload API)`);
console.log('\nTest accounts:');
for (const u of DEMO_USERS) {
  console.log(`  ${u.email} / ${u.password}`);
}
console.log('\nTest the API:');
console.log(`  curl -X POST http://localhost:5000/api/auth/login -H 'Content-Type: application/json' -d '{"email":"${DEMO_USERS[0].email}","password":"${DEMO_USERS[0].password}"}'`);
console.log('---------------------\n');
