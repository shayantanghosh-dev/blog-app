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

## Private hosted portfolio demonstration

The separate `BLOG_STORAGE=sqlite-demo` mode runs the actual registration, login, posts, likes, profile and authorization features using an isolated SQLite database. It is intentionally private: open the hosted URL, enter HTTP Basic username `owner` and the unique `DEMO_ACCESS_PASSWORD` from the hosting dashboard. Then register a disposable app account. Avatar uploads are disabled, and the demo limits account and post counts. All accounts, posts, likes and sessions may be reset on instance restarts or deployments. **Never add real personal or confidential information.**

To deploy the demo on Render, select a Docker web service with the root Dockerfile. Set `BLOG_STORAGE=sqlite-demo`, `DEMO_ACCESS_PASSWORD` (at least 24 random characters), and `SESSION_SECRET` (at least 32 random characters); use `/healthz` as the health check. `RENDER_EXTERNAL_URL` supplies the exact HTTPS origin. No MongoDB or Cloudinary account is required for this mode. The normal MongoDB storage mode remains the default.
