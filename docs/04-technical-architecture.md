# 04 — Technical Architecture & Engineering Principles

This document outlines the initial preferred technology direction and architectural principles. The stack can be refined during technical planning, but must support long-term platform growth without overengineering Phase 0.

---

## 1. Proposed Technology Stack

### Frontend
- **Framework:** Next.js + React + TypeScript
- **Styling & UI:** Tailwind CSS + `shadcn/ui`
- **Goal:** A polished, responsive internal application with a consistent design system.

### Backend
- **Runtime & Framework:** Node.js + NestJS + TypeScript
- **API Style:** REST APIs initially, introducing other communication patterns where appropriate.
- **Rationale:** NestJS provides strong modular structure suited for multiple business domains, integrations, background workers, and automation services.

### Database
- **Primary Store:** PostgreSQL with Prisma ORM.
- **Core Entities:**
  - Users and permissions
  - Projects, modules, and submodules
  - Requirements and tasks
  - Documentation metadata
  - Decisions
  - Integrations and automation configurations
  - Execution history and activity events
- **Vector / AI Retrieval (Later):** `pgvector` or another suitable vector database solution.

### Background Processing (Later)
- **Queue & Broker:** Redis + BullMQ.
- **Workloads:**
  - Scheduled workflows and notification delivery (Email, Teams)
  - Repository event processing
  - AI processing jobs
  - Test execution jobs
  - Report generation and other async tasks

### AI Layer (Later)
- **Potential Providers:** OpenAI API, AWS Bedrock (abstracted behind a provider-independent layer so models can be selected by cost, performance, availability, and task).
- **Capabilities:**
  - Project-specific context and Retrieval-Augmented Generation (RAG)
  - Structured AI outputs and tool calling
  - Controlled actions with human approval and audit logging
- **Hybrid Grounding:** Combine indexed vector knowledge with live structured data from databases, repositories, and connected systems rather than relying on vector search alone.

### Planned Integrations
- **SCM:** GitHub Apps / GitHub APIs, GitLab APIs
- **Work Tracking:** Azure DevOps REST APIs
- **Collaboration & Notifications:** Microsoft Graph API, Microsoft Teams, Email services
- **QA & Performance:** Playwright, Appium / Maestro, k6
- **Security Scanning:** Semgrep, Trivy, Gitleaks, OSV Scanner

### Infrastructure
- **Preferred Direction:** AWS, Docker, Amazon ECS, Amazon S3, CloudWatch, OpenTelemetry.
- **Deployment Approach:** Start with a maintainable setup in Phase 0 and scale infrastructure components as the platform grows.

---

## 2. Architectural & Engineering Principles

1. **Modular Architecture**
   - Keep major domains logically separated (Project Management, Repository Management, Workflow Automation, AI Intelligence, QA Automation, Reporting, Integrations) with clear boundaries and responsibilities.

2. **Integration-First Design**
   - Do not rebuild capabilities that already live in GitHub, GitLab, Azure Boards, or Microsoft Teams. Integrate and centralize information and workflows over them.

3. **Event-Driven Architecture**
   - As capabilities expand, process domain events (PR merged, ticket status changed, release created, QA execution completed, deployment failed, security scan completed) reliably via background jobs with retries, idempotency, and execution history.

4. **Human Approval & Control**
   - AI assists engineers rather than making uncontrolled mutations. Sensitive operations—creating/modifying work items, publishing release notes, triggering production deployments, or changing repository/project configurations—must require authorization and human approval.

5. **Security**
   - Enforce authentication, role-based access control (RBAC), project-level permissions, secure credential storage, least-privilege integration tokens, audit logging, secure webhook signature validation, and protection of source code and confidential docs.

6. **Observability**
   - Provide clear visibility into background job execution, integration failures, AI execution, workflow status, test runs, API errors, and notification delivery.

7. **Extensibility**
   - New modules and third-party integrations should plug in cleanly without major architectural rewrites.

8. **Avoid Overengineering Phase 0**
   - Start with a clean **modular monolith** (adding separate background workers only where required) rather than premature distributed microservices or complex orchestration.
