# 05 — Roadmap & Releases

The platform follows a 5-stage implementation order mapped to Releases **R1–R5**. Rather than building every capability at once, each stage builds cleanly on the central dashboard foundation.

---

## Recommended Implementation Order

1. **Dashboard Foundation (`R1`)** — Central application shell, auth, RBAC, projects, workspaces, modules/roadmap, and initial GitHub + Azure DevOps connections.
2. **Scheduling and Automated Delivery (`R2`)** — Scheduled emails, Microsoft Teams notifications, MOM distribution, templates, and execution logs (Redis + BullMQ).
3. **Release Notes Generation and Posting (`R2`)** — GitHub/GitLab PR & commit monitoring, environment-specific release notes (**Development**, **Staging**, **Production**), human approval, and Teams/email publishing.
4. **Requirement-to-Ticket Automation (`R3`)** — Multi-repository (BE + FE + DB) & doc indexing, contextual AI requirement analysis, duplicate detection, human review, CSV export, and direct Azure Boards creation.
5. **Testing and QA Automation (`R4–R5`)** — Ticket-driven QA on `"Ready for QA"`, Playwright/API/unit/mobile/k6 execution, Semgrep/Trivy/Gitleaks/OSV security scans, QA reports, and advanced engineering insights.

---

## Release Milestones (R1–R5)

### R1 — Platform Foundation *(In Progress)*
- Core authentication, RBAC, and team roles (`Admin`, `Project Manager`, `Team Member`, `Viewer`)
- Project workspaces, modules & roadmap graph, and documentation hub
- GitHub OAuth + PAT fallback, `docs/` sync, and Actions dispatch
- Azure DevOps org discovery, work-item sync, and board views
- Context-grounded AI ticket CSV generator (Groq `openai/gpt-oss-120b`)

### R2 — Scheduling, Delivery & Release Management
- Redis + BullMQ background scheduling engine
- MOM automation and multi-destination delivery (Email + Microsoft Teams channels)
- Automated PR/commit monitoring and environment-specific release notes (`Dev`, `Staging`, `Prod`)
- Human approval gate and release history

### R3 — AI Project Intelligence & Azure Boards Sync
- Persistent codebase & schema indexing across Backend, Frontend, and Docs
- Deep requirement analysis, conflict detection, and dependency mapping
- Interactive review & direct Azure Boards Epic/Feature/Story/Task creation

### R4 — AI QA and Testing Automation
- Ticket-driven test triggers when Azure Boards work items move to `Ready for QA`
- Automated API, Playwright web, and unit test execution
- Structured QA reports and security scanner integration (`Semgrep`, `Trivy`, `Gitleaks`, `OSV Scanner`)

### R5 — Advanced Engineering Intelligence
- AI-assisted exploratory testing, mobile (`Appium`/`Maestro`), and load testing (`k6`)
- AI PR Reviewer, Deployment Monitor, Environment Manager, Incident Management, and Technical Debt Tracker
- Cross-project engineering health insights
