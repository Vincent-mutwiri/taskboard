# Taskboard

A project and task management web app. It is the starting point for the Nairobi Team's ATF AI Challenge warmup, a to-do list app with user accounts.

## What works today

- Projects with tasks and bugs: add, edit, set a status or priority, mark as done, delete
- Private projects and tasks: each user sees and changes only their own
- Open task counts, a dashboard and an activity feed
- Docs, roadmaps, meetings, team chat and an optional AI assistant
- Layouts for phone and desktop

## Known issues: still to do for the warmup

- The warmup needs open sign-up with an email and password.
- Meetings, docs and team chat are still shared between everyone who signs in.
- The extra features need trimming so a first-time user can find their way.
- There is no live deployment or test account yet.

## Stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4 and MongoDB. File uploads use AWS S3, and email uses SMTP.

## Run it locally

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

The AWS and SMTP values are required to build. Placeholders are enough for local login testing, but uploads and email will not work with them.

Google sign-in has been removed. Google settings are not needed to sign up or log in.
```bash
pnpm install
cp .env.example .env.local   # then fill in the values
pnpm dev
```

Open http://localhost:3000. Put your own email in `ADMIN_EMAILS` so that you can sign in the first time.

## Test

`pnpm test` checks with two temporary accounts that neither can see or change the other's projects and tasks. It reads `.env.local` and needs the app running:

```bash
pnpm dev    # in one terminal
pnpm test   # in another
```

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
