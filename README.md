# Taskboard

A simple, focused to-do list and project task manager web app built for the Nairobi Team's ATF AI Challenge warmup, with private user accounts.

## What works today

- **Focused navigation** on desktop and phone: Dashboard, Projects, and Settings (extra workspace features are hidden from the menus)
- **Guided first-time setup**: new users with no projects or tasks see a clear first step to create their first project and add their first task
- **Projects with tasks and bugs**: add, edit, set a status or priority, mark as done, and delete on both desktop and phone-sized screens
- **Private projects and tasks**: each user sees and changes only their own
- **Dashboard overview**: open task counts, a searchable/filterable task list, quick task creation, and a calendar

## Known issues: still to do for the warmup

- Meetings, docs and team chat are still shared between everyone who signs in. They are hidden from the menus, but anyone signed in can open them by address.
- There is no live deployment or test account yet.

## Stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4 and MongoDB. File uploads use AWS S3, and email uses SMTP.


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

- `MONGODB_URI`: your database connection string
- `SESSION_SECRET`: a long random string
- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET`
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL`

All values in .env.example are needed to build, except the Google, ADMIN_EMAILS and GEMINI_API_KEY ones. Placeholders work for AWS and SMTP locally to build. Placeholders are enough for local login testing, but uploads and email will not work with them.

Google sign-in has been removed. Google settings are not needed to sign up or log in.
```bash

## Test

`pnpm test` checks with two temporary accounts that neither can see or change the other's projects and tasks. It reads `.env.local` and needs the app running:

```bash
pnpm dev    # in one terminal
pnpm test   # in another
```

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
