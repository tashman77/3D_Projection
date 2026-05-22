# Review Notes — Academic Defense Preparation

This document contains likely questions from a panel review of this project, along with clear answers. It is intended to help the developer articulate design decisions under questioning.

---

## Q1: Why did you choose SQLite instead of a full database server like PostgreSQL or MySQL?

SQLite is a file-based database that requires no separate server process to install or run. For a capstone project with one developer, one machine, and no concurrent write load from multiple users at the same time, it is the simplest choice that still demonstrates all the database concepts being assessed: schema design, foreign keys, constraints, triggers, and prepared statements.

The main limitation of SQLite is that it serialises writes — only one write can happen at a time. For a production system with many simultaneous users, a server-based database would be necessary. The code is designed so that swapping the database layer would only require changes to `db.js` and the query strings; the route handlers would stay the same.

---

## Q2: Why JWTs instead of traditional server-side sessions?

Sessions require the server to store session data (in memory, a database, or Redis) and look it up on every request. JWTs are self-contained: the token holds the user's `id`, `username`, and `email`, and the server only needs its secret key to verify the token — no database lookup is needed for authentication on every request.

For this project, the simplicity tradeoff is worth it. The main downside of JWTs is that they cannot be invalidated before they expire (a logged-out token is still valid until its 7-day window closes). A production system would address this with a short expiry plus a refresh token, or a token deny-list in the database.

---

## Q3: Walk me through what happens from the moment a user clicks "Sign in" to when they see their dashboard.

1. The Login form calls `AuthContext.login(email, password)`.
2. `login()` calls `loginRequest()`, which sends `POST /api/auth/login` to the Express backend via the configured axios instance.
3. The backend validates the inputs, looks up the user by email, runs `bcrypt.compare()` against the stored hash, signs a JWT with `{ id, username, email }` expiring in 7 days, and returns `{ token, user }`.
4. `AuthContext.login()` stores the token and user object in both React state and `localStorage`, then returns `{ success: true }`.
5. The Login component receives `{ success: true }` and calls `navigate('/dashboard')`.
6. React Router renders `ProtectedRoute → Dashboard`. `ProtectedRoute` checks `AuthContext`: `loading` is false and `user` is not null, so it renders `Dashboard`.
7. `Dashboard` runs its `useEffect`, which calls `getProjects()` (which sends `GET /api/projects` with the JWT in the `Authorization` header), and renders the project grid.

---

## Q4: Why does the API return 404 for an owned resource instead of 403?

The ownership check pattern is `SELECT ... WHERE id = ? AND user_id = req.user.id`. If no row is returned, the server cannot distinguish between "this ID doesn't exist" and "this ID exists but belongs to someone else" without running a second query.

Returning 403 when the ID exists (but belongs to another user) would tell an attacker that the ID is valid and in use by another account. Returning 404 in both cases means a client learns nothing about resources they do not own. This is a standard security practice sometimes called "security through obscurity at the resource existence level."

---

## Q5: How are passwords stored, and why is that secure?

Passwords are hashed with `bcrypt` using 10 salt rounds before being stored in the database. The plain-text password is never written anywhere.

bcrypt is a slow hashing algorithm by design: the `10` in `bcrypt.hash(password, 10)` means 2¹⁰ = 1024 iterations. This makes brute-force attacks expensive even if an attacker obtains the database. bcrypt also automatically generates and stores a random salt inside the hash string, so two users with the same password produce different hashes.

---

## Q6: How is the one-model-per-project rule enforced?

At the **database level**: the `models` table has a `UNIQUE` constraint on `project_id`. Any attempt to insert a second model row for the same project will raise a constraint violation, regardless of what the application code does.

At the **application level**: the upload handler in `backend/routes/models.js` checks for an existing model before inserting. If one exists, it deletes the old file from disk and the old row from the database before inserting the new one. This makes the operation an atomic replace rather than an error.

---

## Q7: What happens step-by-step when a project is deleted?

The delete handler in `backend/routes/projects.js`:
1. Verifies ownership (`WHERE id = ? AND user_id = ?` → 404 if not found).
2. Queries the model row for the project to get its `file_path` (before deletion).
3. Runs `DELETE FROM projects WHERE id = ? AND user_id = ?`. Because `models.project_id` has `ON DELETE CASCADE` and `PRAGMA foreign_keys = ON` is set, the model row is deleted by SQLite automatically.
4. If a `file_path` was found in step 2, calls `fs.unlinkSync(file_path)` to remove the physical file from disk. This is wrapped in a `try/catch` so a missing file does not cause the API call to fail.
5. Returns `204 No Content`.

---

## Q8: Why does the backend use `better-sqlite3` (a synchronous driver) instead of an async driver?

`better-sqlite3` is synchronous, meaning database calls block the Node.js event loop while they execute. This sounds like a performance problem, but for SQLite it is actually advantageous:

- SQLite itself serialises writes, so async wrappers do not provide true parallelism for writes.
- Synchronous code is simpler: no `await`, no promise chains, no callback hell inside route handlers.
- For a single-user capstone project the latency of a local SQLite read (microseconds) is completely negligible.

The only scenario where a synchronous SQLite driver would be a real problem is a high-concurrency production server where hundreds of requests hit the database simultaneously. At that scale, PostgreSQL with an async driver would be the right choice anyway.

---

## Q9: What does the `cancelled` flag in `ProjectView.useEffect` do?

```js
useEffect(() => {
  let cancelled = false;
  async function load() {
    const data = await getProject(id);
    if (!cancelled) setProject(data);
  }
  load();
  return () => { cancelled = true; };
}, [id]);
```

If the user navigates away from the ProjectView page before the API call completes, React unmounts the component. Without the `cancelled` flag, the `setProject(data)` call would still execute after unmount, producing a React warning about state updates on unmounted components and potentially overwriting state in a different component that React has mounted at the same memory location.

The cleanup function returned from `useEffect` sets `cancelled = true`. When the async function resumes after the await, it checks the flag and skips the `setState` call if the component is already gone.

---

## Q10: How do optimistic state updates work in the Dashboard?

After creating, editing, or deleting a project, the backend returns the updated resource in its response. Instead of re-fetching the entire project list (which would add a second round-trip), the Dashboard patches its local React state directly:

- **Create:** prepends the new project to the array with `setProjects(prev => [created, ...prev])`.
- **Edit:** maps over the array and replaces the matching item with the updated fields.
- **Delete:** filters the array to remove the deleted item.

This approach keeps the UI responsive and avoids unnecessary network requests. It works reliably here because the backend is the source of truth for the returned data — we're not guessing what the new state looks like, we're using what the backend confirmed it is.

---

## Q11: Why use React Context for authentication instead of a state management library like Redux?

Redux and similar libraries are designed for complex, deeply nested state that many components need to read and write simultaneously. Authentication state — a single user object and a token — is simple enough that React's built-in `createContext` + `useContext` is sufficient and adds no external dependency.

The `useAuth()` hook makes consumption ergonomic: any component can call `const { user, login, logout } = useAuth()` without importing the context object directly.

---

## Q12: How does `ProtectedRoute` prevent a flash-redirect to `/login` on page refresh?

When the page loads, `AuthContext` starts with `loading = true` and immediately begins reading `localStorage`. This is asynchronous with respect to the first render — React renders the component tree before `useEffect` fires.

Without a `loading` check, `ProtectedRoute` would render on the first paint when `user` is still `null` (because `localStorage` hasn't been read yet), conclude the user is unauthenticated, and redirect to `/login` — even for a user who is genuinely logged in.

The fix: `ProtectedRoute` returns a loading placeholder (`<div>Loading…</div>`) while `loading` is `true`. The `useEffect` in `AuthContext` sets `loading = false` after reading `localStorage`, which triggers a re-render. By then `user` is populated and the protected page renders normally.

---

## Q13: How does the Vite proxy work, and why is it needed?

During development, the React app runs on port 5173 and the Express API runs on port 5000. If the browser sends a request from `localhost:5173` to `localhost:5000`, the browser's same-origin policy blocks the response unless the server sends appropriate CORS headers.

The Vite proxy sidesteps this: the React app sends all `/api/*` requests to its own origin (`localhost:5173`). Vite intercepts these, forwards them to `http://localhost:5000`, and relays the response back. From the browser's perspective, the request never left the frontend's origin, so no CORS issue arises.

The proxy is configured in `frontend/vite.config.js`:

```js
server: {
  proxy: {
    '/api': 'http://localhost:5000'
  }
}
```

In production, an nginx reverse proxy (or similar) would serve both the static frontend files and proxy `/api/*` to the Node.js process, achieving the same single-origin result without Vite.

---

## Q14: How are uploaded files protected from being served directly to other users?

Files are stored in `/backend/uploads/` with UUID-based filenames (e.g. `3f2a1b9c-…-0e4d.glb`). The Express app does **not** serve the uploads folder as static files — there is no `express.static('uploads')` call. A client cannot download another user's model by guessing the filename because the directory is not exposed at all.

The `file_path` and `stored_filename` fields are stored in the database but are never included in API responses. Clients only receive the `original_filename`, `file_extension`, `file_size`, and `uploaded_at` metadata.

---

## Q15: What would need to change to deploy this application to production?

The main areas:

1. **Environment:** The JWT secret must be a cryptographically random string stored securely (not committed to source control). The `.env.example` file documents the required variable.

2. **Static file serving:** Run `npm run build` in the frontend, then configure the Express server (or an nginx reverse proxy) to serve the generated `dist/` folder.

3. **File storage:** Local disk storage works for a single server but breaks with horizontal scaling. Production would use a cloud object store (AWS S3, etc.) and store the object key instead of a file path.

4. **Database:** SQLite is fine for low traffic. For high concurrency, migrate to PostgreSQL. The `better-sqlite3` calls in route handlers would be replaced with an async PostgreSQL client; the query logic stays the same.

5. **HTTPS:** All traffic should be served over HTTPS. JWTs in `localStorage` are readable by JavaScript, but HTTPS prevents interception in transit.

6. **Token expiry:** The current 7-day JWT with no refresh mechanism means users stay logged in for a week even after explicitly logging out. Production would use a short-lived access token (15 minutes) plus a long-lived refresh token stored in an `httpOnly` cookie.

---

## Q16: Why does `models.js` delete the old model file before inserting the new one rather than just overwriting?

Because the stored filename is a UUID that changes with every upload — the new file has a completely different name than the old one. Simply inserting a new row would leave the old file on disk indefinitely (an orphan). The explicit delete-then-insert sequence ensures the filesystem stays clean and only one file per project ever exists in `/backend/uploads/`.

---

## Q17: What does `AUTOINCREMENT` mean in SQLite, and why does it matter?

`INTEGER PRIMARY KEY` in SQLite already auto-increments. Adding `AUTOINCREMENT` adds a stronger guarantee: IDs are never reused after a row is deleted.

Without `AUTOINCREMENT`: if user with ID 5 is deleted and a new user is inserted, SQLite may assign them ID 5 again. This is mostly benign, but it can cause subtle bugs if any external system (e.g. a cache, a URL someone bookmarked) still references the old ID 5 — the reference would now point to the new, unrelated row.

With `AUTOINCREMENT` (used on all three tables): IDs are strictly monotonically increasing and a deleted ID is never reassigned. This is the safer default for web application data.
