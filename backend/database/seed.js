/*
 * seed.js — development seed script for manual testing.
 * Clears all tables and inserts known dummy data so the database is always
 * in a predictable state for testing. Safe to run multiple times.
 *
 * Run with:  npm run seed  (from /backend)
 *
 * NOTE: Password hashes here are placeholders. Phase 3 will replace them
 * with real bcrypt hashes generated at registration time.
 */

const db = require('./db');

// ── Clear existing data ──────────────────────────────────────────────────────
// Delete in child-first order so foreign key constraints are satisfied.
// models → projects → users
db.prepare('DELETE FROM models').run();
db.prepare('DELETE FROM projects').run();
db.prepare('DELETE FROM users').run();

// ── Insert users ─────────────────────────────────────────────────────────────
const insertUserStmt = db.prepare(`
  INSERT INTO users (username, email, password_hash)
  VALUES (@username, @email, @passwordHash)
`);

const aliceResult = insertUserStmt.run({
  username: 'alice',
  email: 'alice@example.com',
  passwordHash: 'PLACEHOLDER_HASH_REPLACE_IN_PHASE_3',
});

const bobResult = insertUserStmt.run({
  username: 'bob',
  email: 'bob@example.com',
  passwordHash: 'PLACEHOLDER_HASH_REPLACE_IN_PHASE_3',
});

const userIds = {
  alice: aliceResult.lastInsertRowid,
  bob: bobResult.lastInsertRowid,
};

// ── Insert projects ───────────────────────────────────────────────────────────
// Alice gets 2 projects, Bob gets 1
const insertProjectStmt = db.prepare(`
  INSERT INTO projects (user_id, name, description)
  VALUES (@userId, @name, @description)
`);

const cityHallResult = insertProjectStmt.run({
  userId: userIds.alice,
  name: 'City Hall Projection',
  description: 'Annual light show mapped to the city hall facade.',
});

const museumResult = insertProjectStmt.run({
  userId: userIds.alice,
  name: 'Museum Entrance',
  description: 'Welcome display for the natural history museum.',
});

const concertResult = insertProjectStmt.run({
  userId: userIds.bob,
  name: 'Concert Stage',
  description: null,
});

const projectIds = {
  cityHall: cityHallResult.lastInsertRowid,
  museum: museumResult.lastInsertRowid,
  concert: concertResult.lastInsertRowid,
};

// ── Insert one model for Alice's first project ────────────────────────────────
const insertModelStmt = db.prepare(`
  INSERT INTO models
    (project_id, original_filename, stored_filename, file_extension, file_path, file_size)
  VALUES
    (@projectId, @originalFilename, @storedFilename, @fileExtension, @filePath, @fileSize)
`);

const cityHallModelResult = insertModelStmt.run({
  projectId: projectIds.cityHall,
  originalFilename: 'city_hall.glb',
  storedFilename: 'seed-model-uuid.glb',
  fileExtension: 'glb',
  filePath: 'uploads/seed-model-uuid.glb',
  fileSize: 12345,
});

const modelIds = {
  cityHall: cityHallModelResult.lastInsertRowid,
};

// ── Print summary ─────────────────────────────────────────────────────────────
console.log('\n--- Seed complete ---');
console.log(`Users inserted:    2  (IDs: ${userIds.alice}, ${userIds.bob})`);
console.log(`Projects inserted: 3  (IDs: ${projectIds.cityHall}, ${projectIds.museum}, ${projectIds.concert})`);
console.log(`Models inserted:   1  (ID: ${modelIds.cityHall})`);
console.log('---------------------\n');
