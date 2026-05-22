# Architecture — 3D Projection Mapping Project Manager

This document explains the technical design of the system for reviewers and contributors. It covers the overall structure, each layer's responsibilities, and the key design decisions made during development.

---

## 1. System Overview

The application is a traditional client–server web app:

```
┌─────────────────────────────────────────────────────────────┐
│  Browser                                                    │
│  React SPA (Vite, React Router v6)                          │
│  ┌───────────┐  ┌──────────┐  ┌──────────────────────────┐ │
│  │ Auth pages│  │Dashboard │  │ ProjectView              │ │
│  │ Login     │  │(CRUD)    │  │ (model upload, viewer)   │ │
│  │ Signup    │  └──────────┘  └──────────────────────────┘ │
│  └───────────┘                                              │
│        │ axios + JWT Bearer token                           │
└────────┼────────────────────────────────────────────────────┘
         │ HTTP /api/*
         ▼
┌─────────────────────────────────────────────────────────────┐
│  Express REST API  (Node.js, port 5000)                     │
│  ┌──────────────┐ ┌────────────────┐ ┌───────────────────┐ │
│  │ /api/auth    │ │ /api/projects  │ │ /api/models       │ │
│  │ signup/login │ │ CRUD + owner   │ │ upload/replace/   │ │
│  │              │ │ verification   │ │ delete + owner    │ │
│  └──────────────┘ └────────────────┘ └───────────────────┘ │
│        │                    │                  │             │
│        ▼                    ▼                  ▼             │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  better-sqlite3  →  backend/database/app.db          │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  /backend/uploads/   (model files on disk)                  │
└─────────────────────────────────────────────────────────────┘
```

During development the Vite dev server proxies `/api/*` to `http://localhost:5000`. In production both would sit behind the same origin (e.g. nginx reverse proxy), so no CORS configuration would be needed.

---

## 2. Backend Architecture

**Entry point:** `backend/server.js`

The server starts by:
1. Loading `.env` with `dotenv`.
2. Verifying `JWT_SECRET` exists and is at least 16 characters — the process exits with a message if not.
3. Importing `backend/database/db.js`, which opens the SQLite connection and runs `CREATE TABLE IF NOT EXISTS` for all tables on first run.
4. Mounting three route groups: `/api/auth`, `/api/projects`, `/api/models`.
5. Registering a 404 handler for unrecognised routes and a global 500 handler for unexpected errors.

**Middleware stack per request (protected routes):**

```
Incoming request
  → cors()
  → express.json()
  → authenticateToken   (reads + verifies JWT, attaches req.user)
  → route handler
  → response
```

**`authenticateToken`** (`backend/middleware/auth.js`):
Reads `Authorization: Bearer <token>` from the request header, calls `jwt.verify()` with `process.env.JWT_SECRET`, attaches the decoded payload to `req.user`, and calls `next()`. Any failure (missing header, expired token, wrong signature) returns a generic 401 — the error message does not distinguish between cases to avoid leaking information.

---

## 3. Database Schema

The database uses three tables. `PRAGMA foreign_keys = ON` is set on every connection so cascades work in SQLite.

```sql
users
  id          INTEGER PRIMARY KEY AUTOINCREMENT
  username    TEXT NOT NULL UNIQUE
  email       TEXT NOT NULL UNIQUE
  password    TEXT NOT NULL            -- bcrypt hash, never the plain-text password
  created_at  TEXT DEFAULT (datetime('now'))

projects
  id          INTEGER PRIMARY KEY AUTOINCREMENT
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
  name        TEXT NOT NULL
  description TEXT DEFAULT ''
  created_at  TEXT DEFAULT (datetime('now'))
  updated_at  TEXT DEFAULT (datetime('now'))

models
  id                INTEGER PRIMARY KEY AUTOINCREMENT
  project_id        INTEGER NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE
  stored_filename   TEXT NOT NULL        -- UUID-based name on disk, never exposed to clients
  original_filename TEXT NOT NULL        -- original name shown in the UI
  file_extension    TEXT NOT NULL        -- .glb / .gltf / .fbx
  file_size         INTEGER NOT NULL     -- bytes
  file_path         TEXT NOT NULL        -- absolute path, never exposed to clients
  uploaded_at       TEXT DEFAULT (datetime('now'))
```

The `UNIQUE` constraint on `models.project_id` enforces the one-model-per-project rule at the database level — it cannot be bypassed in application code.

An `AFTER UPDATE` trigger on the `projects` table automatically sets `updated_at = datetime('now')` whenever a row changes.

**Cascade behaviour:**
- Deleting a `users` row cascades to `projects`, which cascades to `models` (rows only).
- Application code must separately delete the physical file from `/backend/uploads/` when a model or project row is deleted, because SQLite has no knowledge of the filesystem.

---

## 4. Authentication Flow

### Signup

```
Client                        Server
  │                              │
  ├── POST /api/auth/signup ─────►
  │   { username, email,         │ 1. Validate inputs (length, format)
  │     password }               │ 2. Check for duplicate username/email (single OR query)
  │                              │ 3. bcrypt.hash(password, 10)
  │                              │ 4. INSERT into users
  │                              │ 5. jwt.sign({ id, username, email }, secret, '7d')
  │◄──────────────────────────── │
  │   201 { token, user }        │
  │                              │
  ├── Store token in localStorage│
  └── Navigate to /dashboard     │
```

### Login

Same shape, but step 2 is `bcrypt.compare()` against the stored hash. The same 401 error message is returned whether the email is not found or the password is wrong — this prevents username enumeration.

### Authenticated requests

```
Client                        Server
  │                              │
  ├── GET /api/projects ─────────►
  │   Authorization: Bearer <jwt>│ authenticateToken middleware:
  │                              │   jwt.verify(token, secret) → { id, username, email }
  │                              │   req.user = decoded payload
  │                              │ Route handler:
  │                              │   SELECT WHERE user_id = req.user.id
  │◄──────────────────────────── │
  │   200 [ ...projects ]        │
```

The JWT payload contains `{ id, username, email }` and expires after 7 days. There is no token refresh endpoint — when a token expires the user must log in again.

---

## 5. REST API Endpoints

### Authentication

| Endpoint | Method | Auth | Request body | Response |
|----------|--------|------|--------------|----------|
| `/api/auth/signup` | POST | No | `{ username, email, password }` | `201 { token, user }` |
| `/api/auth/login` | POST | No | `{ email, password }` | `200 { token, user }` |

### Projects

All project endpoints require `Authorization: Bearer <token>`.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/projects` | GET | List the authenticated user's projects (with `has_model` boolean) |
| `/api/projects` | POST | Create a new project |
| `/api/projects/:id` | GET | Get a project including its model metadata (or `null`) |
| `/api/projects/:id` | PUT | Update name / description |
| `/api/projects/:id` | DELETE | Delete project, model row, and model file |

### Models

All model endpoints require `Authorization: Bearer <token>`.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/models/upload/:projectId` | POST | Upload (or replace) a 3D model file |
| `/api/models/:projectId` | GET | Get model metadata for a project |
| `/api/models/:projectId` | DELETE | Delete the model file and its database row |

**File upload details:**
- Accepted extensions: `.glb`, `.gltf`, `.fbx`
- Files are stored in `/backend/uploads/` with a UUID-based name to avoid collisions and path-traversal risks
- The original filename and file size are preserved in the database for display purposes
- `stored_filename` and `file_path` are never returned to the client

**Ownership pattern:**
Every route handler queries `WHERE id = ? AND user_id = req.user.id` rather than a bare `WHERE id = ?`. If no row matches (either because the resource does not exist or it belongs to a different user), the handler returns **404**, not 403. This prevents a client from learning whether a resource ID exists for another user.

---

## 6. Frontend Architecture

The frontend is a React 18 single-page application built with Vite.

**Routing** (React Router v6):

| Path | Component | Protected |
|------|-----------|-----------|
| `/` | Redirects to `/dashboard` | — |
| `/login` | `Login` | No |
| `/signup` | `Signup` | No |
| `/dashboard` | `Dashboard` | Yes |
| `/projects/:id` | `ProjectView` | Yes |
| `*` | Redirects to `/dashboard` | — |

`ProtectedRoute` wraps protected pages. It checks `AuthContext.loading` first — if the context is still reading `localStorage`, it renders a loading placeholder rather than immediately redirecting. This prevents a flash-redirect to `/login` on page refresh for already-authenticated users.

**Component tree:**

```
App
├── AuthProvider (context)
│   ├── Login
│   ├── Signup
│   ├── ProtectedRoute → Dashboard
│   │   ├── Navbar
│   │   └── Modal (create/edit project form)
│   └── ProtectedRoute → ProjectView
│       └── Navbar
```

---

## 7. State Management and Data Flow

There is no global state library (no Redux, no Zustand). State is managed with React's built-in hooks:

**AuthContext** (`src/context/AuthContext.jsx`) holds the only piece of global state: the current user object and JWT. All other state is local to the component that owns it.

**Data fetching pattern:**
- Components fetch their own data in a `useEffect` on mount.
- `ProjectView` uses a `cancelled` flag inside its `useEffect` to avoid calling `setState` after the component unmounts (a React anti-pattern that produces console warnings).
- After a CRUD operation, local state is patched from the API response rather than re-fetching the full list. The backend returns the updated/created object, so the frontend can update precisely the affected item without an extra round-trip.

**API client** (`src/api/client.js`):
A single configured axios instance is shared by all API helper modules:
- **Request interceptor:** reads the token from `localStorage` and adds `Authorization: Bearer <token>` to every outgoing request.
- **Response interceptor:** if the backend returns 401, clears `localStorage` and does a hard redirect to `/login` (`window.location.href`). A hard redirect resets all React state cleanly, which is the simplest way to handle a forced logout without leaving stale data in memory.

---

## 8. Security Design Decisions

| Concern | Decision | Reason |
|---------|----------|--------|
| Password storage | `bcrypt` with 10 salt rounds | Industry standard; computationally expensive to brute-force |
| Token type | Stateless JWT (7-day expiry) | No server-side session store needed; acceptable tradeoff for a capstone |
| Ownership check | `WHERE id = ? AND user_id = ?` → 404 | Returning 404 instead of 403 hides the existence of other users' resources |
| Duplicate user detection | `WHERE username = ? OR email = ?` single query | Avoids timing differences between two separate lookups |
| File naming | UUID-based stored filenames | Prevents collisions and path-traversal attacks using the original filename |
| Sensitive fields | `stored_filename` and `file_path` never returned | Clients have no need for internal storage paths |
| JWT secret validation | Server refuses to start without a valid secret | Prevents accidental deployment with a weak or missing secret |
| CSRF | Not applicable here | The app uses token-based auth in a header, not a cookie — header-based tokens are not sent automatically by the browser, so CSRF does not apply |
| XSS | React's JSX escapes all interpolated values by default | No raw HTML insertion anywhere in the codebase |
| SQL injection | `better-sqlite3` prepared statements via `db.prepare(...).run(params)` | Parameters are always bound, never concatenated into query strings |
