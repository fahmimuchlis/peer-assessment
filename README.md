# Peer Assessment

Peer assessment web app with Google Sign-In. Only Gmail addresses registered in the database can log in and submit.

Live: https://peer-assessment-sable.vercel.app (lecturer dashboard: `/admin.html`)

## Stack
- **GitHub** – this repo; every push to `main` deploys to Vercel.
- **Vercel** – static pages (`index.html` role picker, `mahasiswa.html` student form, `admin.html` lecturer/admin dashboard, `privacy.html`) and serverless API in `api/`.
- **Neon Postgres** – courses, students (with Gmail), submissions and evaluations (`db/schema.sql`).

## API
- `GET /api/me` – who is logged in, their course(s), group and classmates.
- `POST /api/submit` – save one evaluation (19 indicators, 1.0–4.0; score = (sum−19)/57×100).
- `GET /api/admin/results[?courseId=]` – lecturer only: per-course summary and all evaluations.
- `POST /api/admin/students` – lecturer only: add or update students (`academic_year,course_code,course,name,email,group`).
- `POST /api/admin/courses` – lecturer only: edit a course's code, name or academic year.
- `GET/POST/DELETE /api/admin/lecturers` – lecturer only: list, add or remove lecturers.

## Environment variables (Vercel)
- `DATABASE_URL` – set by the Neon integration.
- `GOOGLE_CLIENT_ID` – OAuth Web client ID; the site's domain must be in its Authorised JavaScript origins.
- `ADMIN_EMAILS` – main lecturer Gmail addresses (comma-separated). Other lecturers are added in the dashboard under *Manage lecturers*.

## Database setup
`DATABASE_URL=... npm run db:setup -- students.csv` creates the tables and imports a CSV (`academic_year,course_code,course,name,email,group`).
A course is identified by its name plus academic year, so the same course can run again next year.
Keep student CSVs out of this public repo.

## Rules
- All 19 sliders must be moved for every member; the evaluator assesses themselves too.
- The highest total in a group must be unique.
- One submission per student per course (unless `allow_resubmit` is `true` in `settings`).
