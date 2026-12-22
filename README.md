# Demo 2 — Standard full-stack deployment (SamDeploy demo)

▶ Live demo: https://samdeploy-demo-standard.onrender.com (free hosting — may take ~30s to wake)

> **Demo project, not client work.** Built by SamDeploy to show proof for the
> **Standard package — ₹4,999**: frontend + backend + database, Docker/Nginx,
> domain + SSL, 3 days' post-launch support.

## What this proves
- Frontend, backend API and PostgreSQL database running together in production
- Docker Compose orchestration with health checks
- Nginx reverse proxy in front of the app
- Environment variables kept out of code (`.env`, never committed)
- Clean handover: this README + `HANDOVER.md`

## Stack
- Frontend: static HTML/CSS/JS served by Nginx
- Backend: Node.js (Express) API — `GET /api/health`, `GET /api/visits`
- Database: PostgreSQL 16 (Docker volume, data survives restarts)
- Proxy: Nginx (`nginx.conf`)

## Run it (on the server)
```bash
cp .env.example .env   # then edit .env with real values — never commit it
docker compose up -d --build
docker compose ps      # all services should be healthy/running
curl http://localhost/api/health
```

Then point the domain's DNS A record to the server and enable HTTPS with
Let's Encrypt (see `DEPLOY-CHECKLIST.md`).

## Packages
Basic ₹3,000 · Standard ₹4,999 · Pro ₹9,999
SamDeploy — fixed-cost application deployment, exact handover date agreed upfront.
