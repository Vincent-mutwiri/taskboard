# Taskboard

A simple, focused to-do list and project task manager web app built for the Nairobi Team's ATF AI Challenge warmup, with private user accounts.

## What works today

- **Focused navigation** on desktop and phone: Dashboard, Projects, and Settings (extra workspace features are hidden from the menus)
- **Guided first-time setup**: new users with no lists or tasks see a clear first step to create their first list and add their first task
- **Projects (lists) with tasks and bugs**: add, edit, set a status or priority, mark as done, and delete on both desktop and phone-sized screens
- **Private projects and tasks**: each user sees and changes only their own
- **Dashboard overview**: open task counts, a searchable/filterable task list, quick task creation, and a calendar

## Known issues: still to do for the warmup

- There is no live deployment or test account yet.
- Extra routes (such as meetings, docs, roadmaps, and team chat) remain in the codebase hidden from navigation and are not part of the warmup flow.

## Stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4 and MongoDB. File uploads use AWS S3, and email uses SMTP.

## Hosting

The app runs on Vercel, with its database on MongoDB Atlas. Both keep data on the server, so lists are the same on every device.

Set the variables from `.env.example` in the Vercel project, using the live address for `APP_BASE_URL`. Use a different `SESSION_SECRET` from your local one.

## Run it locally

You need Node.js 20.9 or newer, pnpm and a MongoDB database.

```bash
pnpm install
cp .env.example .env.local   # then fill in the values
pnpm dev
```

Open http://localhost:3000 and create an account with an email and password.

### Settings

Set these in `.env.local`:

| Variable | Needed | What it is |
| --- | --- | --- |
| `APP_BASE_URL` | Yes | The address of the app, `http://localhost:3000` locally |
| `MONGODB_URI`, `MONGODB_DB` | Yes | Database connection string and database name |
| `SESSION_SECRET` | Yes | Random string of at least 32 characters. Run `openssl rand -base64 32` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET` | Yes | S3 bucket for uploaded files |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL` | Yes | Email account for notifications |
| `CRON_SECRET` | No | Lets Vercel's daily job send notification summaries |
| `ADMIN_EMAILS` | No | Signing up does not make anyone an admin |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | No | Google Calendar connection only, not sign-in |
| `GEMINI_API_KEY` | No | AI assistant |

The app does not start if a required value is empty. For local testing, placeholders work for the AWS and SMTP values, but uploads and email will not work with them.

## Test

`pnpm test` checks with two temporary accounts that neither can see or change the other's projects and tasks. It reads `.env.local` and needs the app running:

```bash
pnpm dev    # in one terminal
pnpm test   # in another
```

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
