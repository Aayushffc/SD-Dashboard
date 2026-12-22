# 04 — Technical Architecture & Engineering Principles

This document outlines the implemented technology stack, live deployment topology, planned infrastructure additions, and core engineering principles.

---

## 1. Implemented & Target Technology Stack

### Frontend (`SD-Dashboard`)
- **Framework:** Next.js 16 (App Router, Cache Components, Turbopack) + React 19 + TypeScript
- **Styling & UI:** Tailwind CSS v4 + `shadcn/ui` + Lucide React
- **Session Auth:** Auth.js v5 (`next-auth`) delegating credential validation to `SD-dashboard-BE` (`POST /api/auth/login`)
- **Deployment:** Vercel (`https://sd-dashboard-neon.vercel.app`)

### Backend (`SD-dashboard-BE`)
- **Runtime & Framework:** Node.js + NestJS 12 (ESM) + TypeScript
- **Validation & API Docs:** Zod v4 DTO validation with live Scalar API Reference (`/docs` and `/api/docs`) generated directly from Zod schemas
- **Auth:** JWT (`@nestjs/jwt`) + bcrypt password hashing + RBAC (`ADMIN`, `PROJECT_MANAGER`, `TEAM_MEMBER`, `VIEWER`)
- **Deployment:** Render (`https://sd-dashboard-be.onrender.com`)

### Database
- **Primary Store:** Neon PostgreSQL (`sdd`) with Prisma ORM v7 (`@prisma/adapter-pg`)
- **Core Entities:**
  - Users, OAuth/PAT `Account` tokens, and permissions
  - Projects, platform modules, submodules, requirements, tasks, and decisions
  - Documentation (`Document` + `DocumentRevision`)
  - GitHub `RepositoryConnection`, `GitHubWorkflowRun`, and `GitHubPullRequest`
  - Azure DevOps `AzureDevOpsConnection` and `AzureWorkItem`
  - Engineering workflows, ideas, and activity logs
- **Vector / AI Retrieval (Planned):** `pgvector` or dedicated semantic index for larger multi-repo knowledge bases

### AI Layer
- **Implemented:** Groq Chat Completions (`openai/gpt-oss-120b`) powering multi-repository, doc, and Azure Boards context-grounded ticket generation + Azure Boards CSV export (`/ai`)
- **Future Provider Abstraction:** OpenAI API / AWS Bedrock fallback routing behind a unified AI gateway, RAG indexing, and controlled human-approved actions

### Integrations
- **Implemented:**
  - **GitHub:** OAuth App + per-user PAT fallback (for restricted orgs without Admin approval), recursive `docs/` extraction, PR & Actions runs sync, `workflow_dispatch` execution, and run re-execution
  - **Azure DevOps:** Org project discovery, background import jobs with live progress polling (work items, Azure Git repos, pipelines, sprints/iterations), and Hub Project cleanup on unlink
- **Planned:**
  - **Scheduling & Delivery:** Redis + BullMQ, Microsoft Graph API (Microsoft Teams), and Email provider (MOMs, scheduled updates, alerts)
  - **QA & Security:** Playwright, Appium / Maestro, k6, Semgrep, Trivy, Gitleaks, OSV Scanner
  - **Storage & Observability:** AWS S3 (via storage abstraction), CloudWatch, OpenTelemetry

---

## 2. Architectural & Engineering Principles

1. **Modular Architecture** — Keep business domains logically separated (`Auth`, `Projects`, `GitHub`, `AzureDevOps`, `AI`, `Modules`, `Roadmap`, `Documentation`, `Settings`).
2. **Integration-First Design** — Integrate with GitHub, Azure Boards, and Microsoft Teams rather than rebuilding their core editors.
3. **Event-Driven Automation** — Use webhooks and background workers (with retries and idempotency) as scheduled delivery and ticket-driven QA roll out.
4. **Human Approval & Control** — AI drafts tickets, release notes, and QA findings for human review before mutating Azure Boards or publishing production announcements.
5. **Security** — RBAC, encrypted/server-side OAuth & PAT storage, least-privilege tokens, and no secrets exposed to the browser.
6. **Practical Modular Monolith** — Keep deployment simple (Vercel FE + Render BE + Neon PostgreSQL) and introduce Redis/BullMQ workers when scheduling and QA runners require async queues.
