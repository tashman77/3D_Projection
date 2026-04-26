# 3D Projection Mapping Project Manager

## Description

A full-stack web application that lets users create accounts, log in, and manage 3D projection mapping projects. Each project can have one 3D model file (.glb, .gltf, or .fbx) uploaded to it. The model is eventually rendered in a Unity WebGL viewer embedded in the browser — for now that area is a placeholder div. The app is built as a university capstone project and prioritises clear, readable code over complexity.

## Tech Stack

- **Frontend:** React 18 (Vite, JavaScript), plain CSS
- **Backend:** Node.js + Express
- **Database:** SQLite via `better-sqlite3`
- **Authentication:** JWT (`jsonwebtoken`) + password hashing (`bcrypt`)
- **File uploads:** `multer`, stored on local disk in `/backend/uploads`

## Folder Structure

```
/
├── backend/
│   ├── database/        # Database connection and schema setup (Phase 2)
│   ├── middleware/      # Express middleware — JWT auth guard (Phase 3)
│   ├── routes/          # Route handlers — auth, projects, models (Phases 3–4)
│   ├── uploads/         # Uploaded 3D model files stored here (Phase 4)
│   ├── server.js        # Express app entry point
│   └── .env.example     # Template for required environment variables
├── frontend/
│   ├── public/          # Static assets served as-is by Vite
│   └── src/
│       ├── api/         # Axios functions for talking to the backend (Phase 5)
│       ├── components/  # Reusable UI components (Phases 5–7)
│       ├── context/     # React context for global auth state (Phase 5)
│       ├── pages/       # Full-page components tied to routes (Phases 5–7)
│       ├── App.jsx      # Root component with routing
│       ├── main.jsx     # React DOM entry point
│       └── index.css    # Global CSS resets
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js 18 or higher
- npm (comes with Node.js)

## Setup Instructions

1. **Clone the repository**
   ```bash
   git clone <repo-url>
   cd 3D_Projection
   ```

2. **Install backend dependencies**
   ```bash
   cd backend
   npm install
   ```

3. **Create the backend environment file**
   ```bash
   cp .env.example .env
   ```
   Open `.env` and replace `JWT_SECRET` with a long, random string.

4. **Install frontend dependencies**
   ```bash
   cd ../frontend
   npm install
   ```

## Running the App

Start both servers in separate terminal windows:

**Backend** (runs on port 5000):
```bash
cd backend
npm run dev
```

**Frontend** (runs on port 5173):
```bash
cd frontend
npm run dev
```

Then open **http://localhost:5173** in your browser.

> The Vite dev server proxies all `/api/*` requests to `http://localhost:5000`, so both servers must be running at the same time.

## Project Phases

This project was built in 8 deliberate phases so that each piece of functionality can be reviewed and understood in isolation:

| Phase | Description |
|-------|-------------|
| 1 | Repository skeleton, folder structure, and configuration (this phase) |
| 2 | SQLite database connection and schema |
| 3 | User registration and login (JWT auth) |
| 4 | Project creation and 3D model file upload |
| 5 | Frontend auth pages and API client |
| 6 | Frontend project dashboard |
| 7 | Frontend model viewer (Unity placeholder) |
| 8 | Polish, error handling, and final review |

## Notes

- Uploaded 3D model files are stored in `/backend/uploads/`. This folder is tracked by git (via `.gitkeep`) but its contents are ignored.
- The SQLite database file is created automatically the first time the backend starts (Phase 2). It is excluded from git.
- There is no separate `.env` file in the repository — copy `.env.example` to `.env` and fill in your own values before running the backend.
