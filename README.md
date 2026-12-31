<h1 align="center">DevBlog</h1>
<p align="center"><b>A full-stack developer journal and social blogging workspace</b><br/>Write articles, build a profile, edit posts and react to editorial content.</p>
<p align="center"><a href="https://devblog-z04s.onrender.com/"><img src="https://img.shields.io/badge/Live_Demo-166534?style=flat-square&logo=render&logoColor=white" alt="Live Demo"/></a> · <a href="https://nodejs.org/">Node.js</a> · <a href="https://expressjs.com/">Express</a> · <a href="https://ejs.co/">EJS</a> · <a href="https://www.mongodb.com/docs/">MongoDB</a> / <a href="https://www.sqlite.org/">SQLite</a> · <a href="https://github.com/shayantanghosh-dev/blog-app/actions/workflows/ci.yml"><img src="https://github.com/shayantanghosh-dev/blog-app/actions/workflows/ci.yml/badge.svg" alt="CI"/></a></p>

![DevBlog live sample article feed](docs/screenshots/feed.jpg)

## Overview

DevBlog is a lightweight server-rendered blogging application for developer learning notes and technical articles. It implements a complete account and content lifecycle with session-backed authentication and ownership checks. It also has a disposable portfolio mode so visitors can explore the product without submitting actual personal information.

### Try the live demo

[Open DevBlog](https://devblog-z04s.onrender.com/) and choose **Explore sample workspace**. Browse sample editorial posts; use **New Post** to write synthetic content; visit your profile to manage your own posts. You can create a disposable account instead. Do not use a real password or confidential writing. Data may reset when free hosting sleeps or redeploys.

| Sign-in and registration entry | Article creation |
|---|---|
| [![DevBlog live login](docs/screenshots/login.jpg)](docs/screenshots/login.jpg) | [![DevBlog live post editor](docs/screenshots/editor.jpg)](docs/screenshots/editor.jpg) |

Live captures: 29 December 2026, synthetic public portfolio workspace.

## Features

- Username/password registration, sign-in, logout and session handling.
- Feed with editorial sample posts and the current guest's own content in portfolio mode.
- Create, edit and delete owned posts; like/unlike accessible posts.
- Personal profile and optional Cloudinary avatar uploads in MongoDB mode.
- Form validation, escaped EJS rendering and server-side access checks.
- SQLite demonstration mode without an external MongoDB or Cloudinary service.

## Architecture

```mermaid
flowchart LR
    B["Browser / EJS views"] --> E["Express routes and forms"]
    E --> A["Session + bcrypt + ownership checks"]
    A --> S["Storage adapter"]
    S --> M[("MongoDB / Mongoose")]
    S --> D[("SQLite demo")]
    A --> C["Cloudinary avatars (optional Mongo mode)"]
```

Normal mode stores accounts, posts and sessions in MongoDB. Hosted mode uses SQLite for isolated demo records and disables avatar uploads. Authentication and authorization run on the server; rendered templates do not constitute an access-control boundary.

| Layer | Technology |
|---|---|
| Server | Node.js, Express |
| UI | EJS, CSS, client-side JavaScript |
| Auth | express-session, bcrypt |
| Persistence | MongoDB/Mongoose or hosted SQLite |
| Images | Optional Cloudinary + Multer |
| Testing / delivery | Node test runner, Docker, Render |

## Repository structure

```text
app.js       Express application, middleware and routes
views/       Sign-in, registration, feed, profile and post views
public/      Styles and client scripts
storage/     SQLite portfolio storage adapter
tests/       EJS views, isolated integration and rate-limiter tests
lib/         Bounded request limiter
Dockerfile   Hosted container
.env.example Environment template
```

## Local development

Use Node 24 and a dedicated MongoDB development database.

```bash
git clone https://github.com/shayantanghosh-dev/blog-app.git
cd blog-app
npm ci
cp .env.example .env
# Configure MONGO_URL, SESSION_SECRET and APP_ORIGIN.
npm test
npm start
```

Open `http://localhost:3000`. Set the three optional Cloudinary variables only if you need avatars. Use a unique random session secret. Never commit .env files.

| Environment variable | Purpose |
|---|---|
| MONGO_URL | Dedicated database connection in normal mode |
| SESSION_SECRET | Unique secret for session signing (32+ characters in production) |
| APP_ORIGIN | Exact browser origin (HTTPS in production) |
| CLOUD_NAME, CLOUD_API_KEY, CLOUD_API_SECRET | Optional server-side avatar upload |
| BLOG_STORAGE=sqlite-demo | Disposable hosted storage choice |
| DEMO_DB_PATH | Optional local SQLite file path |

## Verification

Run `npm test` and `node --check app.js`. The integrated suite also covers cross-account attempts, post validation, origin checks, rate-limit responses and security headers. See [operational checks](docs/OPERATIONS.md). The template tests exercise signed-in/out views, missing authors, ownership controls, escaping, avatars and forms. The live portfolio login, sample feed and editor were visually verified on 29 December 2026 after the free service woke.

## Deployment and limitations

The live Render service uses the root Dockerfile, `BLOG_STORAGE=sqlite-demo`, a unique server-side session secret and `/healthz` readiness. Render supplies the HTTPS origin. Guest creation and writes are bounded; other guests' posts are not exposed.

For durable operation configure MongoDB with least-privilege credentials, `NODE_ENV=production`, `MONGO_URL`, a private session secret and HTTPS `APP_ORIGIN`. Production readiness requires moderation, durable backup/recovery, distributed rate-limiting review, dependency audits and end-to-end testing of the configured database and image provider.

---

<p align="center"><sub>Built by <a href="https://github.com/shayantanghosh-dev">Shayantan Ghosh</a></sub></p>
