# Feedback Hub

A working clone of Windows **Feedback Hub** — Fluent-style UI (blue tiles, sign-in flow,
category picker, submission form) backed by a real Express + SQLite REST API.

## Stack

- **Backend:** Node.js, Express, and Node's **built-in `node:sqlite`** module (file-based DB —
  no native compiling, no Visual Studio / build tools needed on any OS)
- **Frontend:** Plain HTML/CSS/JS (no build step) — served as static files by the same Express server

> Requires **Node.js 22.5 or newer** (for `node:sqlite`). Check your version with `node -v`.
> You'll see an `ExperimentalWarning: SQLite is an experimental feature` on startup — that's
> expected and harmless, it just means the API may change in a future Node release.

## Features

- Home screen with "Report a problem" / "Suggest a feature" tiles, search, sign-in card
- "Help make Windows better" landing with Suggestion / Problem / Compliment tiles
- Submission form: title, description, category (area), optional name
- Decorative sign-in modal (Microsoft account / Work account picker) — UI only, no real auth
- Feedback activity board: search, filter by type/area/status, sort by votes or newest
- Upvote ("I have the same problem") — one vote per browser, toggleable
- Detail view with status change and comments
- Seeded with realistic sample feedback on first run

## Run it

```bash
cd backend
npm install
npm start
```

Then open **http://localhost:4000** — the frontend is served from the same server, so there's
nothing else to start.

The SQLite database file (`backend/feedback.db`) is created automatically on first run and
seeded with sample entries. Delete it to reset.

## API reference

| Method | Route                          | Description                          |
|--------|--------------------------------|---------------------------------------|
| GET    | `/api/feedback`                | List feedback (query: `status`, `category`, `area`, `sort`, `q`) |
| GET    | `/api/feedback/meta`           | Valid categories / statuses / areas   |
| GET    | `/api/feedback/stats`          | Counts by status / category           |
| GET    | `/api/feedback/:id`            | Single item with comments             |
| POST   | `/api/feedback`                | Create feedback                       |
| PATCH  | `/api/feedback/:id/status`     | Update status                         |
| POST   | `/api/feedback/:id/vote`       | Toggle upvote for `voterId`           |
| POST   | `/api/feedback/:id/comments`   | Add a comment                         |
| DELETE | `/api/feedback/:id`            | Delete feedback                       |

## Notes

- Sign-in and file-attachment buttons are intentionally decorative — this is a self-contained
  demo without real Microsoft-account OAuth or file storage wired up.
- Categories follow Feedback Hub's own model: `problem`, `suggestion`, `compliment`, each with
  an `area` (Desktop Environment, File Explorer, etc.).
