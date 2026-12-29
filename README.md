# DevBlog — Mini Social Blogging App

DevBlog is a full-stack Express/EJS social blogging app with registration, login, personal profiles, posts, editing, deletion and likes. Accounts, posts and sessions are stored in MongoDB; Cloudinary avatar uploads are optional.

## Run locally

1. Use Node.js 24 and a dedicated MongoDB database.
2. Run `npm ci`.
3. Copy `.env.example` to `.env`. Set `MONGO_URL` and a random `SESSION_SECRET`. Set `APP_ORIGIN` to the exact browser origin (default: `http://localhost:3000`).
4. Optionally set all three Cloudinary variables to enable avatar uploads.
5. Run `npm test` and `npm start`.

## Render deployment

Create a Node web service using this repository: build command `npm ci`, start command `npm start`, health check `/healthz`. Configure `NODE_ENV=production`, `MONGO_URL`, a unique random `SESSION_SECRET` of at least 32 characters, and the exact HTTPS `APP_ORIGIN` (or Render's automatically supplied `RENDER_EXTERNAL_URL`). Keep these secrets in the hosting dashboard, not GitHub. Use an isolated MongoDB database with least-privilege credentials. Avatar uploads are disabled until Cloudinary credentials are configured.

The original MongoDB deployment is no longer serving the app. The normal durable deployment requires a working MongoDB connection; do not point this app at an unrelated database. Before opening public registration, implement and verify production-grade rate limiting, moderation, backup/recovery and monitoring; review dependencies and test real email/avatar infrastructure separately if used.

## Verification

`npm test` exercises the EJS views for signed-in and signed-out users, missing authors, profile controls, escaping, optional avatar uploads and remaining form templates. Node syntax checking is available with `node --check app.js`.

## Live portfolio demonstration

[Open DevBlog](https://devblog-z04s.onrender.com). Sign in, create a disposable account, or explore a sample workspace without credentials. Hosted SQLite demo mode provides real posts, editing, likes, and profile management. The feed contains synthetic editorial posts and the current account's own posts; other guest data is not accessible. Avatar uploads are disabled in this mode. Free-host data may reset; never enter sensitive data.

Deploy with the root Dockerfile, `BLOG_STORAGE=sqlite-demo`, a random `SESSION_SECRET` (32+ characters), and health check `/healthz`. The HTTPS origin is supplied by Render. No shared HTTP Basic Auth password is required. Normal MongoDB mode remains the default. Guest creation and writes are bounded; this is not production infrastructure.
