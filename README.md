# 3D Projection Mapping Project Manager

A full-stack web application built as a university capstone project at the University of Petra. Users create accounts, log in, and manage 3D projection mapping projects. Each project can have one 3D model file attached to it (.glb, .gltf, or .fbx). A Unity WebGL viewer is planned for a future phase; the viewer area is a placeholder div in the current build.

---

## Features

- **User accounts** — register and log in with email and password
- **Project management** — create, edit, and delete projection mapping projects
- **3D model upload** — attach one model file per project (GLB, GLTF, or FBX)
- **Model management** — replace or delete an attached model at any time
- **Persistent sessions** — JWT stored in `localStorage` keeps users logged in across page refreshes
- **Ownership enforcement** — every data operation verifies the requesting user owns the resource
- **Cascade deletes** — deleting a project automatically removes its model file from disk and the database

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, React Router v6, plain CSS |
| Backend | Node.js 18+, Express 4 |
| Database | SQLite via `better-sqlite3` |
| Auth | JSON Web Tokens (`jsonwebtoken`) + `bcrypt` password hashing |
| File uploads | `multer` (disk storage, UUID filenames) |
| HTTP client | Axios (with request/response interceptors) |

---

## Architecture Overview

```
Browser (React SPA)
       │  HTTP /api/*
       ▼
Vite dev proxy ──► Express REST API  ──► SQLite (better-sqlite3)
                         │
                    /backend/uploads/
                    (uploaded model files)
```

The frontend and backend are two separate Node processes during development. The Vite dev server proxies all `/api/*` requests to `http://localhost:5000` so the React app never hardcodes the backend URL. In production, both would be served from the same origin behind a reverse proxy.

---

## Folder Structure

```
3D_Projection/
├── backend/
│   ├── database/
│   │   ├── db.js          # Opens the SQLite connection, runs schema setup on startup
│   │   ├── schema.sql     # Human-readable schema reference (not executed directly)
│   │   └── seed.js        # Populates test users and projects for development
│   ├── middleware/
│   │   └── auth.js        # authenticateToken — JWT verification middleware
│   ├── routes/
│   │   ├── auth.js        # POST /api/auth/signup and /api/auth/login
│   │   ├── projects.js    # CRUD for /api/projects (all routes require auth)
│   │   └── models.js      # Upload/replace/delete for /api/models (all routes require auth)
│   ├── uploads/           # Uploaded model files live here (gitignored contents)
│   ├── server.js          # Express app entry point
│   ├── .env.example       # Required environment variable template
│   └── package.json
├── frontend/
│   ├── public/
│   └── src/
│       ├── api/
│       │   ├── client.js      # Configured axios instance with auth interceptors
│       │   ├── auth.js        # signupRequest / loginRequest helpers
│       │   └── projects.js    # getProjects, createProject, uploadModel, … helpers
│       ├── components/
│       │   ├── Navbar.jsx     # Top navigation bar for authenticated pages
│       │   ├── Modal.jsx      # Generic dialog overlay for forms
│       │   └── ProtectedRoute.jsx  # Redirects unauthenticated users to /login
│       ├── context/
│       │   └── AuthContext.jsx  # Global auth state + login/signup/logout actions
│       ├── pages/
│       │   ├── Login.jsx      # Sign-in form
│       │   ├── Signup.jsx     # Registration form
│       │   ├── Dashboard.jsx  # Project grid with create/edit/delete
│       │   └── ProjectView.jsx  # Project detail with model upload and Unity placeholder
│       ├── App.jsx            # Root component, route definitions
│       ├── main.jsx           # React DOM entry point
│       └── index.css          # Global CSS resets and design tokens (CSS custom properties)
├── .gitignore
├── README.md
├── ARCHITECTURE.md
└── REVIEW_NOTES.md
```

---

## Prerequisites

- **Node.js 18 or higher** (the project was developed on Node 24)
- **npm** (included with Node.js)

---

## Setup Instructions

### 1. Install backend dependencies

```bash
cd backend
npm install
```

### 2. Create the environment file

```bash
cp .env.example .env
```

Open `.env` and replace `JWT_SECRET` with a long, random string (at least 32 characters). The server will refuse to start if this value is missing or too short.

### 3. Install frontend dependencies

```bash
cd ../frontend
npm install
```

---

## Running the App

Start both servers in **separate terminal windows**.

**Backend** — runs on `http://localhost:5000`:
```bash
cd backend
npm run dev
```

**Frontend** — runs on `http://localhost:5173`:
```bash
cd frontend
npm run dev
```

Then open **http://localhost:5173** in a browser.

> Both servers must be running at the same time. The Vite dev server proxies all `/api/*` requests to `http://localhost:5000`, so API calls from the browser hit the Express backend.

---

## Seeding the Database

To populate the database with test accounts and sample projects:

```bash
cd backend
npm run seed
```

This inserts two test users. Their credentials are printed to the terminal after seeding. Both use the password `password123`.

> The seed script clears existing data before inserting, so it is safe to run multiple times.

---

## API Summary

All project and model endpoints require a valid JWT in the `Authorization: Bearer <token>` header.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Authenticate and receive a JWT |
| GET | `/api/projects` | List the current user's projects |
| POST | `/api/projects` | Create a new project |
| GET | `/api/projects/:id` | Get a single project (with model metadata) |
| PUT | `/api/projects/:id` | Update project name or description |
| DELETE | `/api/projects/:id` | Delete a project and its model |
| POST | `/api/models/upload/:projectId` | Upload (or replace) a 3D model |
| GET | `/api/models/:projectId` | Get model metadata for a project |
| DELETE | `/api/models/:projectId` | Delete the attached model |

Full request/response shapes and security details are documented in [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Project Phases

The project was built in 8 deliberate phases so that each layer of functionality can be reviewed in isolation:

| Phase | Description |
|-------|-------------|
| 1 | Repository skeleton, folder structure, and project configuration |
| 2 | SQLite database connection, schema, and seed data |
| 3 | User authentication — signup, login, JWT middleware |
| 4 | Projects and models REST API with file upload |
| 5 | Frontend foundation — Auth context, axios client, routing, design tokens |
| 6 | Login and signup pages (real forms replacing Phase 5 placeholders) |
| 7 | Dashboard (project CRUD) and ProjectView (model upload, Unity placeholder) |
| 8 | Comment audit, documentation, and review preparation |

---

## Notes

- Uploaded model files are stored in `/backend/uploads/`. The folder is tracked by git via a `.gitkeep` file, but file contents are gitignored.
- The SQLite database (`backend/database/app.db`) is created automatically when the backend first starts. It is gitignored.
- Copy `.env.example` to `.env` — the example file is committed, the real `.env` is not.
