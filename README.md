<h1 align="center">DevBlog</h1>
<p align="center"><b>A full-stack developer journal and social blogging workspace</b><br/>Write articles, build a profile, edit posts and react to editorial content.</p>
<p align="center"><a href="https://devblog-shayantan.vercel.app/"><img src="https://img.shields.io/badge/Live_Demo-2563EB?style=flat-square&logo=vercel&logoColor=white" alt="Live Demo"/></a> <a href="https://github.com/shayantanghosh-dev/blog-app/actions/workflows/ci.yml"><img src="https://github.com/shayantanghosh-dev/blog-app/actions/workflows/ci.yml/badge.svg" alt="CI"/></a> <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js"/></a> <a href="https://expressjs.com/"><img src="https://img.shields.io/badge/Express-323330?style=flat-square&logo=express&logoColor=white" alt="Express"/></a> <a href="https://ejs.co/"><img src="https://img.shields.io/badge/EJS-90A93A?style=flat-square&logo=ejs&logoColor=white" alt="EJS"/></a> <a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite"/></a> <a href="https://www.mongodb.com/docs/"><img src="https://img.shields.io/badge/MongoDB-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB"/></a> <a href="https://devblog-z04s.onrender.com/healthz"><img src="https://img.shields.io/badge/Render_API-166534?style=flat-square&logo=render&logoColor=white" alt="Render API"/></a></p>
<p align="center"><a href="#overview">Overview</a> · <a href="#try-the-live-demo">Product tour</a> · <a href="#features">Features</a> · <a href="#architecture">Architecture</a> · <a href="#local-development">Setup</a> · <a href="#verification">Verification</a></p>

The Vercel-hosted editorial workspace loads separately from the backend. Sign in, create an account, or explore a synthetic guest session.

## Overview

DevBlog is a full-stack blogging application with a static, responsive editorial frontend and a server-rendered alternative for developer learning notes and technical articles. It implements a complete account and content lifecycle with session-backed authentication and ownership checks. It also has a disposable portfolio mode so visitors can explore the product without submitting actual personal information.

### Try the live demo

[Open DevBlog](https://devblog-shayantan.vercel.app/) and choose **Explore guest workspace**. Browse sample editorial posts, search and filter your feed; use **Write an article** to write synthetic content; visit your profile to manage your own posts. You can create a disposable account instead. Do not use a real password or confidential writing. Data may reset when free hosting sleeps or redeploys.

| Sign-in and registration entry | Article creation |
|---|---|
| [![DevBlog live login](docs/screenshots/login.jpg)](docs/screenshots/login.jpg) | [![DevBlog live post editor](docs/screenshots/editor.jpg)](docs/screenshots/editor.jpg) |

These captures show the original server-rendered interface (29 December 2026). Updated interface screenshots are generated as artifacts by the [browser verification workflow](https://github.com/shayantanghosh-dev/blog-app/actions/workflows/ci.yml).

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
    B["Vercel static frontend"] -->|same-origin JSON proxy| E["Render / Express API"]
    R["EJS fallback"] --> E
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
| UI | Vercel static HTML, CSS, JavaScript; EJS fallback |
| Auth | express-session, bcrypt |
| Persistence | MongoDB/Mongoose or hosted SQLite |
| Images | Optional Cloudinary + Multer |
| Testing / delivery | Node test runner, Playwright, GitHub Actions, Vercel, Docker, Render |

## Repository structure

```text
app.js       Express application, middleware, forms and JSON API
frontend/    CDN-served editorial UI and same-origin proxy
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

Run `npm test` and `node --check app.js`. The integrated suite also covers cross-account attempts, post validation, origin checks, rate-limit responses and security headers. See [operational checks](docs/OPERATIONS.md). The template tests exercise signed-in/out views, missing authors, ownership controls, escaping, avatars and forms. The JSON API integration test additionally checks sign-in, guest access, session restoration, cross-account isolation, content lifecycle and profile changes. Playwright exercises the new frontend against a disposable database at 360, 390, 768 and 1440 px widths.

## Deployment and limitations

The [Vercel frontend](https://devblog-shayantan.vercel.app/) serves the first screen independently of the backend. The JSON API is proxied through its same-origin `/api/portfolio/*` routes; the Express service permits only its own origin and this specific portfolio frontend for state-changing API requests. Login and writes may still wait for a Render cold start; the interface displays a clear connection state. The original [server-rendered alternative](https://devblog-z04s.onrender.com/) remains available.

The Render service uses the root Dockerfile, `BLOG_STORAGE=sqlite-demo`, a unique server-side session secret and `/healthz` readiness. Render supplies the HTTPS origin. Guest creation and writes are bounded; other guests' posts are not exposed.

For durable operation configure MongoDB with least-privilege credentials, `NODE_ENV=production`, `MONGO_URL`, a private session secret and HTTPS `APP_ORIGIN`. Production readiness requires moderation, durable backup/recovery, distributed rate-limiting review, dependency audits and end-to-end testing of the configured database and image provider.

---

<p align="center"><sub>Built by <a href="https://github.com/shayantanghosh-dev">Shayantan Ghosh</a></sub></p>
