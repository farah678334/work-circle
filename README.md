# Work Circle: Al Jana Staff Hub

One web app where Al Jana's staff chat, share files, log attendance and raise complaints, instead of using WhatsApp, Google Drive, Google Meet and email.

## Team
- Backend (Express): Farah
- Frontend (React): <your partner's name>

## Tech
- Frontend: React (Vite)
- Backend: Express (Node.js)
- Database, login, file storage and live chat: Supabase

## Folders
- `backend/` Express server
- `frontend/` React app
- `database/` SQL files. `01` to `06` were run by Roaa when she built the database. `07_grants.sql` gives logged-in users table permissions and was run afterwards. Don't run any of them again.

## Branches
- `main` is the final stable version. We merge into it only when the project is tested and finished.
- `dev` is where all the work is merged.
- Every Jira task gets its own branch, created from `dev`.

## Git rules
1. Never code directly on `main` or `dev`.
2. Name task branches `feature/<short-name>`, for example `feature/chat-routes`.
3. Commit small and often with a clear message, for example `Add chat routes`.
4. When the task works, push the branch and open a Pull Request with base `dev`.
5. The other person looks at the Pull Request and merges it.
6. Before starting a new task: `git checkout dev` then `git pull`.
7. On Day 6, after the full test passes, we open one Pull Request from `dev` into `main`.
8. Never commit `.env` files or secret keys (`sb_secret_...`).

## Daily routine
1. `git checkout dev`
2. `git pull`
3. `git checkout -b feature/<task-name>`
4. Work, then `git add .`, `git commit -m "message"`, `git push -u origin feature/<task-name>`
5. Open a Pull Request into `dev` and ask the other person to merge it.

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
Instructions will be added when the React app is created.

Never commit `.env` files or any key starting with `sb_secret_`.
