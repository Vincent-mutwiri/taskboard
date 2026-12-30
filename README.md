# Taskboard

A project and task management web app. It is the starting point for the Nairobi Team's ATF AI Challenge warmup, a to-do list app with user accounts.

## What works today

- Projects with tasks and bugs: add, edit, set a status or priority, mark as done, delete
- Open task counts, a dashboard and an activity feed
- Docs, roadmaps, meetings, team chat and an optional AI assistant
- Layouts for phone and desktop

## Known issues: still to do for the warmup

- Sign-in uses Google and only admits invited emails. The warmup needs open sign-up with an email and password.
- Everyone who signs in shares the same projects. The warmup needs each user to see only their own lists.
- Deleting a project goes through an admin request.
- The extra features need trimming so a first-time user can find their way.
- There is no live deployment or test account yet.

## Stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4 and MongoDB. File uploads use AWS S3, and email uses SMTP.

## Run it locally

You need Node.js 20.9 or newer, pnpm, a MongoDB database and a Google OAuth client.

```bash
pnpm install
cp .env.example .env.local   # then fill in the values
pnpm dev
```

Open http://localhost:3000. Put your own email in `ADMIN_EMAILS` so that you can sign in the first time.

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
