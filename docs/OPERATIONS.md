# Deployment and operational checks

This is a single-instance disposable portfolio demo, not a durable multi-user SaaS.

| Control | Implementation / limitation |
|---|---|
| Authentication | Session rotation, bcrypt, secure production cookies, auth request limiting |
| Authorization | Server-side ownership and demo guest isolation; cross-account negative tests |
| Input validation | Bounded URL-encoded body, username/password/title/content validation, request origin check |
| Database transactions | SQLite like toggle transaction; MongoDB like toggle atomic update |
| Rate limit | Per-IP authentication and per-account writes; bounded in-memory state; reset on restart; not distributed |
| Error handling | Explicit client error statuses and generic 500 |
| Automated tests | Node test runner; integration starts isolated SQLite instance |
| Secret management | Environment variables; unique secrets; never publish .env |
| Dependency scanning | Run npm audit --omit=dev; review findings before production |
| Database migrations | Existing SQLite schema bootstraps at startup; durable migrations not implemented |
| Deployment | Render Dockerfile and GitHub Actions CI; verify target commit before redeploy |
| Monitoring | /healthz readiness and structured HTTP logs |
| Logging | Request ID, route pattern, method, status and latency; no request bodies or secrets |
| Performance | No production load or throughput claims; measure small synthetic workloads locally |
| Accessibility / mobile | Review keyboard navigation, contrast and 320px view; visual checks remain |
| Backup / recovery | Demo is disposable; durable MongoDB operator must configure and test recovery |
| Rollback | Redeploy last known-good commit on Render; assess database compatibility first |
| Code review | Review pull-request diff and green CI before merging |
| Security testing | Origin, ownership, validation and limiter tests; MongoDB/Cloudinary E2E and penetration testing remain |

After deployment check health, guest access, registration/sign-in, post create/edit/delete, profile update, cross-account isolation and sign-out with disposable sample data. Do not load-test the public free service.
