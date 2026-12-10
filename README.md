# Work Circle: Al Jana Staff Hub

One web app where Al Jana's staff chat, share files, log attendance and raise complaints, instead of using WhatsApp, Google Drive, Google Meet and email.

## Team
- Backend (Express): Farah
- Frontend (React): Roaa

## Tech
- Frontend: React (Vite)
- Backend: Express (Node.js)
- Database, login, file storage and live chat: Supabase

## Folders
- `backend/` Express server
- `frontend/` React app
- `database/` SQL files. `01` to `06` were run by Roaa when she built the database. `07_grants.sql` gives logged-in users table permissions and was run afterwards. Don't run any of them again. The one exception is `09_reset_demo_data.sql`: it resets the demo data and is meant to be run before each demo (see "Demo" below).

## Branches
- `main` is the final stable version. We merge into it only when the project is tested and finished.
- `dev` is where all the work is merged.
- Every Jira task gets its own branch, created from `dev`.

## Git rules
1. Never code directly on `main` or `dev`.
2. Name task branches `feature/<short-name>`, for example `feature/chat-routes`.
3. Commit small and often with a clear message, for example `Add chat routes`.
4. When the task works, push the branch and open a Pull Request with base `dev`.
5. The author merges their own Pull Request into `dev` when the task works. No review is needed before merging.
6. Before starting a new task: `git checkout dev` then `git pull`.
7. On Day 6, after the full test passes, we open one Pull Request from `dev` into `main`.
8. Never commit `.env` files or secret keys (`sb_secret_...`).

## Daily routine
1. `git checkout dev`
2. `git pull`
3. `git checkout -b feature/<task-name>`
4. Work, then `git add .`, `git commit -m "message"`, `git push -u origin feature/<task-name>`
5. Open a Pull Request into `dev`, then merge it yourself.

## Jira
Tasks are on our Jira board (project: team-communication-platform). Move a task to Done only when it works.

## Running the project

### Backend (http://localhost:5000)
1. `cd backend`
2. `npm install`
3. Create `backend/.env` with these three lines (ask Farah or Roaa for the values):
   ```
   PORT=5000
   SUPABASE_URL=
   SUPABASE_PUBLISHABLE_KEY=
   ```
4. `npm run dev`
5. Open http://localhost:5000/api/health. It should show `{"status":"ok"}`.

### Frontend (http://localhost:5173)
Start the backend first, because the frontend talks to it.
1. `cd frontend`
2. `npm install`
3. Create `frontend/.env` with these lines:
   ```
   VITE_API_URL=http://localhost:5000
   VITE_SUPABASE_URL=https://izjzcphzoksycgujkfxv.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<the sb_publishable_ key>
   ```
   The two Supabase values are only used for live messages (Realtime). Use the publishable key, never an `sb_secret_` key.
4. `npm run dev`
5. Open http://localhost:5173 and log in with a test user (for example `maya@example.com`).

How the frontend is organised (`frontend/src/`):
- `App.jsx`: all the pages (routes). `/` goes to `/chats`.
- `api.js`: the one helper for calling the backend. It adds the login token to every request, and on a `401` it clears the tokens and goes back to `/login`.
- `AuthContext.jsx`: remembers who is logged in (`useAuth()` gives `user`, `login`, `logout`).
- `components/ProtectedRoute.jsx`: sends logged-out users to `/login`.
- `components/Layout.jsx`: the sidebar (links, user name, role, department, Log out).
- `supabase.js`: the Supabase client, used only to RECEIVE live messages (Realtime). Sending always goes through the backend.
- `pages/`: one file per page. `Chats.jsx` is the chat list plus the open chat (`/chats/<chat id>`).
- `components/ChatList.jsx`, `components/ChatWindow.jsx`, `components/StaffPicker.jsx`: the parts of the Chats page.
- `index.css`: all styles. Colors are at the top.

Never commit `.env` files or any key starting with `sb_secret_`.

## Deployment (Netlify)
The frontend is hosted on Netlify. The backend is hosted on Render (https://work-circle.onrender.com).

Netlify settings (Site configuration → Build & deploy):
| Setting | Value |
|---|---|
| Base directory | `frontend` |
| Build command | `npm run build` |
| Publish directory | `frontend/dist` |

Environment variables (Site configuration → Environment variables):
```
VITE_API_URL=https://work-circle.onrender.com
VITE_SUPABASE_URL=https://izjzcphzoksycgujkfxv.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<the sb_publishable_ key>
```

Good to know:
- Vite puts these values into the built files at **build time**. After changing one on Netlify, start a new deploy (Deploys → Trigger deploy) or the site keeps the old value.
- `frontend/public/_redirects` sends every address (like `/chats` or `/track`) to `index.html`, so refreshing a page works. React Router then shows the right page.
- On Render, the backend must allow the Netlify address: set `FRONTEND_URL` to the site's URL (for example `https://work-circle.netlify.app`), without a `/` at the end. Otherwise the browser blocks every call (CORS error).
- Never put an `sb_secret_` key in Netlify: everything that starts with `VITE_` is visible to anyone who opens the site.

## Demo

### Run it locally
1. Backend: `cd backend`, `npm install`, `npm run dev`. Check http://localhost:5000/api/health shows `{"status":"ok"}`.
2. Frontend (a second terminal): `cd frontend`, `npm install`, `npm run dev`. Open http://localhost:5173.
(The `.env` files are described in "Running the project" above.)

### Test users
All test users have the password `Test1234!`.

| Email | Name | Role | Department | Good for showing |
|---|---|---|---|---|
| `maya@example.com` | Maya S. | staff | Programs | Check in, chat, files, sending complaints (also anonymous) |
| `karim@example.com` | Karim F. | head | Programs (its head) | Announcements, Team tab (Programs only), approving leave |
| `rana@example.com` | Rana T. | hr | Finance & Admin | Inbox, replying to requests, Excel export |
| `director@example.com` | Nadia (Director) | director | Management | Anonymous suggestions, Team tab (everyone) |
| `omar@example.com` | Omar K. | staff | Media & Communication | On leave today in the demo data |

Roaa's own account has the `admin` role (Programs).

### Before the demo
1. In Supabase, open SQL Editor → New query, paste `database/09_reset_demo_data.sql` and Run. It deletes all test chats, attendance and requests and creates clean demo data **for today**, so run it on the demo day. It cannot be undone; read the comment at the top first.
2. Open https://work-circle.onrender.com/api/health and wait for `{"status":"ok"}`. The free server sleeps when nobody uses it, and waking up can take up to a minute.

What the demo data contains:
- Today's attendance: Karim 08:47 and the director 08:55 (on time), Rana 09:24 (late), Omar on leave. Maya has not checked in yet, so you can check her in during the demo.
- Requests:
  - REQ-0100: Maya's leave request to HR.
  - REQ-0101: an anonymous suggestion to the director. You can show `/track` with **REQ-0101** and the code **`demo-garden-2027`**.
  - REQ-0102: Omar's IT issue, in progress, with a reply from Rana.
- Chats: an announcement seen by 2 people, messages in Programs, the "Spring Festival 2027" group and a Rana–Karim direct chat.

The full test of a normal office day is in `docs/TEST_REPORT.md`.
