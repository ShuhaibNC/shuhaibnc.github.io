# MyCampus Web

A browser port of the [MyCampus Android app](https://github.com/ShuhaibNC/MyCampus),
a direct client for the CEV Etlab student API
(https://api2.students.etlab.app/api/v1, institute `cev`). Served at
https://shuhaibnc.github.io/mycampus/ as a standalone static app: `index.html`,
`styles.css`, `app.js`. No build step, no npm, no external CDN or fonts.
Relative asset paths inside the folder; only the shared site assets
`/theme-init.js` and `/icon.png` are absolute.

## Live only: read this first

There is no sample-data mode. Sign in with your CEV Etlab username and
password and every section loads your real data from the student API.
A browser cannot call the student API directly (no CORS), so login and
data go through the MyCampus Cloudflare Worker (below), which logs in
server-side. Your password is sent only to that Worker, used once
inside the login handler, and never stored or logged. The session
token lives in `sessionStorage` only and is cleared on sign out.

Any section the student API does not return (or a route that fails)
shows an honest empty state. Nothing is filled in locally: no invented
attendance, fees, notices, exams, assignments or grades. The only
built-in reference data in `app.js` is the official KTU MCA 2020-scheme
paper names (used to label a subject code when the API sends no name),
period times, day names and the portal attendance-status colours.

A failed login says so plainly: invalid username/password, or that the
server could not be reached. There is no fallback sign-in.

## Live mode (Cloudflare Worker)

- **Worker project:** `~/workspace/mycampus-worker/`. A single
  Cloudflare Worker (`src/index.js`, no framework) logs in to the
  student API and serves the data as JSON: `POST /api/login`,
  `GET /api/profile`, `/api/attendance?sem=N`, `/api/monthly?month=YYYY-MM`,
  `/api/timetable?month=YYYY-MM`, `/api/results?sem=N`, plus the newer
  sections (`/api/notices`, `/api/circulars`, `/api/fees`, `/api/dues`,
  `/api/exams`, `/api/university-results`, `/api/assignments`,
  `/api/evaluations`, `/api/dashboard`, `/api/subjects`, `/api/teachers`,
  `/api/calendar`). The old portal-scraping layer (cev.etlab.in form
  login, cookie jar, HTML parsers) was removed in the full conversion
  (2026-11-14); the portal Worker source is backed up at
  `~/workspace/mycampus-worker-backup-portal-20261114`.
- **Deployed at** `https://mycampus-worker.shnc.workers.dev`, set as
  the `WORKER_URL` constant at the top of `app.js`.
- **Sessions are stateless:** the API Bearer token (+ the student's
  semester from login) is encrypted with AES-GCM under a `WORKER_SECRET`
  secret and returned as an opaque token (12h expiry). Nothing is stored
  on the server. Credentials are used once, inside the login handler,
  and never stored or logged. A failed login fails honestly with the
  API's own error.
- **CORS is allow-listed** to `https://shuhaibnc.github.io` (plus
  `http://localhost:*` for local dev). `/api/login` is throttled per IP.
  A 401/403 from the student API becomes `401 {error:
  'SESSION_EXPIRED'}` on data routes, and the site shows the login
  screen with "Session expired. Please sign in again."
- **Semesters come from the API:** the login response carries the
  student's semester record id and name, and `/api/semesters` drives
  the semester pickers. The record id (e.g. 97) is never shown as a
  semester number, and no semester list is invented locally.
- **Timetable is month-based:** the API returns per-day entries for
  a month (`/timetablenew?month=YYYY-MM`), so the Timetable tab renders
  a week view from cached months (with prev/next week navigation).
  The Home "today's classes" card uses the same month data. The
  dashboard has no attendance key, so the Home attendance ring keeps
  coming from `/attendancebysubject`.
- **Profile shows everything:** the Profile tab renders all fields from
  `/profile` (student details, contact, academic, attendance summary,
  bank details, portfolio sections, features), with bank + portfolio
  folded in from `/profile/bank` and `/profile/portfolio`. Missing
  values show a dash; nothing is invented. Read-only display only.

## Empty states and honesty rules

- Series results, university results, notices, fees, exams and
  assignments appear only when the student API publishes them;
  otherwise the tab says nothing is published yet.
- Teacher names come from `/subjects` and the timetable entries;
  when the API sends none, only the Theory/Lab tag is shown.
- Blank-cell rule (from Android b24): a cell with no visible text can
  never read as Absent. Empty cells are N/A (grey) or Holiday (light),
  never red.
- The Home calendar uses `/api/calendar`; if that returns nothing it
  is built only from the live monthly attendance grid plus Sundays.

## Features

Home (greeting, attendance ring, today's classes, subject chart,
weekly Mon-Sun strip with tap-a-day period detail, due-soon alerts,
latest notices, calendar, quick actions), Attendance (semester picker
from the API, per-subject rows with below-75% flags, monthly day-wise
grid with portal legend), Timetable (week view from the month-based
API, Periods 1-7, prev/next week), Results (semester picker, series
groups, university results, honest empty states), Notices (searchable,
circulars merged in), Fees (summary, instalments, receipts), Exams,
Assignments (with evaluations), Profile (photo or initials avatar, all
profile fields grouped, Appearance, About, Sign out). Top nav tabs on
desktop, bottom tab bar under 720px.

## Themes

12 themes in the picker: Default, AMOLED, Midnight, Forest, Catppuccin
Mocha, Paper, plus Nord, Dracula, Solarized Dark, Rose Pine, Gruvbox and
Ocean. The 6 new themes were also added to the main site
(`docs/.vitepress/theme/themes.css` and `theme-prefs.ts`) so the shared key
works everywhere. Preferences use the shared localStorage key
`shuhaib-site-prefs-v1` (theme, accent, text size, density, corners), so a
theme picked here follows the visitor to the main site and vice versa.
Two MyCampus-only extras (font family, content width) live under a
separate key `mycampus-prefs-v1` so the shared key stays compatible.
`theme-init.js` plus a small inline script in `<head>` apply both before
first paint, so there is no flash of the default theme.
