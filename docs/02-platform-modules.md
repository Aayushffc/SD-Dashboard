# 02 — Proposed Platform Modules

The platform comprises six major modules (Modules A–F) representing the overall product vision. These modules will be introduced progressively across releases rather than all in the initial release.

---

## Module A: Workflow Automation Engine

A centralized system for automating repetitive engineering and communication workflows.

### Planned Capabilities

1. **Meeting Minutes of Meeting (MOM) Automation**
   - Create and manage meeting records.
   - Maintain meeting summaries and action items.
   - Distribute MOMs through email.
   - Automatically post MOMs to selected Microsoft Teams channels.
   - Track action items and their completion status.
   - Support recurring meetings and scheduled reminders.

2. **Email Automation**
   - Send structured engineering updates.
   - Distribute reports and project notifications.
   - Send reminders for pending tasks and approvals.
   - Support predefined email templates.
   - Allow configurable recipients and distribution lists.

3. **Microsoft Teams Integration**
   - Connect Teams channels to projects.
   - Automatically post project updates.
   - Notify channels when PRs are merged or releases are created.
   - Distribute MOMs and important announcements.
   - Send QA results, deployment notifications, and alerts.
   - Support configurable notification rules.

4. **Scheduled Workflows**
   - Schedule recurring jobs.
   - Generate daily, weekly, and monthly engineering summaries.
   - Send reminders for pending reviews and unresolved blockers.
   - Automate recurring reporting activities.

5. **Workflow Builder**
   - Configurable interface to define custom workflows with triggers, conditions, and actions.
   - *Example:* When a pull request is merged into the `development` branch, generate a release note and notify the relevant Teams channel.

---

## Module B: Repository and Release Management

A centralized interface for monitoring repository activity and managing release-related information.

### Planned Capabilities

1. **Repository Integration**
   - Integrate GitHub and GitLab.
   - Connect multiple repositories to individual projects.
   - Display repository information.
   - Monitor branches, commits, pull requests, and merge activity.
   - Track PR status and review activity.

2. **Pull Request Monitoring**
   - Display open, merged, and closed PRs.
   - Track review status and identify pending reviews.
   - Associate PRs with projects, requirements, and tasks.
   - Maintain a history of code changes.

3. **Automated Release Notes**
   - Generate structured release notes from actual repository activity rather than manual descriptions by understanding:
     - Merged PRs and target branches.
     - Affected projects and environments (e.g., Development, Staging, Production).
     - Introduced features, fixes, or improvements.
     - Associated tickets or requirements.

4. **Release Notifications**
   - Automatically publish release notes to relevant Teams channels and send email notifications when required.
   - Maintain a history of releases.
   - Support manual review and approval before publishing.

5. **Future Possibilities**
   - AI-assisted PR reviews.
   - Change impact analysis.
   - Risk detection before releases.
   - Deployment monitoring.
   - Release comparison between environments.

---

## Module C: AI Project Intelligence and Requirement Management

A project-aware AI system that maintains contextual knowledge per project rather than behaving like a generic chatbot.

### Project Knowledge Sources

- Source code and repository structure
- Backend and frontend architecture
- Database schemas and relationships
- API documentation and technical documentation
- Existing requirements, user stories, and Azure Boards work items
- Pull requests and commit history
- Deployment configurations and environment information (where appropriate)
- Previous technical decisions
- QA reports and known issues

### Requirement Analysis

When a user provides a requirement in natural language (e.g., *"We need to introduce a referral reward system where users receive points when someone registers through their referral link."*), the AI should:

1. Understand the requirement.
2. Identify the affected project.
3. Analyze the existing project architecture.
4. Examine relevant modules and existing implementations.
5. Identify dependencies and potential conflicts.
6. Determine which components need modification.
7. Identify missing information and assumptions.
8. Suggest a structured implementation approach.
9. Break the requirement into development tasks.

### Task Generation

Generated work items can include:
- Epic
- Feature
- User Story
- Backend Task
- Frontend Task
- Database Task
- Infrastructure Task
- QA Task
- Documentation Task

Each generated item includes:
- Title
- Description
- Acceptance criteria
- Technical considerations
- Dependencies
- Relevant modules
- Expected outcome
- Suggested priority

The system should also detect duplicate or overlapping requirements and warn about potential conflicts with existing functionality.

### Azure Boards Integration

- Integrate with Azure DevOps and Azure Boards.
- Require review and authorization from an approved user before creating or modifying work items in Azure Boards (never blindly write work items without approval).

---

## Module D: AI QA and Automated Testing

A centralized QA automation system connecting requirements, development progress, testing, and reporting.

### Planned Capabilities

1. **Ticket-Driven QA Automation**
   1. A developer completes a task.
   2. The Azure Boards ticket moves to `"Ready for QA"`.
   3. The platform receives the event.
   4. It identifies the affected project and relevant test suites.
   5. It triggers the appropriate testing workflow.
   6. It collects the results.
   7. It generates a structured QA report.
   8. It updates the relevant ticket or surfaces results for review.

2. **Automated Testing Integrations**
   - **Web UI:** Playwright
   - **Backend APIs:** API testing frameworks
   - **Existing Suites:** Unit and integration test suites
   - **Mobile:** Appium or Maestro
   - **Performance:** k6
   - Reuse existing project testing infrastructure wherever possible.

3. **AI-Assisted Testing**
   - Understand acceptance criteria.
   - Identify test scenarios and generate test cases.
   - Suggest edge cases and identify regression risks.
   - Analyze failed tests, explain failures in clear language, and suggest potential fixes.

4. **QA Reporting**
   - Test execution summary (passed/failed counts).
   - Reproducible failure information, logs, and screenshots.
   - Affected functionality, potential severity, and suggested next steps.

5. **Security Scanning**
   - Centralize scan results from tools such as **Semgrep**, **Trivy**, **Gitleaks**, **OSV Scanner**, and dependency/vulnerability scanners.
   - Associate security reports with projects, releases, and repositories.

6. **Human Approval & Result Classification**
   - AI-generated results must not automatically certify a release as safe.
   - Clearly distinguish between:
     - Automated test results
     - AI-generated observations
     - Human QA verification
     - Approved release status

---

## Module E: Central Project Management Dashboard

The unified interface bringing all platform capabilities together so users do not have to switch across separate internal applications.

### Planned Capabilities

1. **Project Overview**
   - List all projects with status, current phase/release, recent activity, pending tasks, blockers, and quick access.

2. **Project Workspace (Per Project)**
   - Project overview and objectives
   - Technical stack and architecture information
   - Repository connections
   - Documentation and requirements
   - Tasks and progress
   - Releases
   - QA and security information
   - Project-specific AI knowledge
   - Activity history

3. **Development Monitoring**
   - Pull request status, commit activity, branch information, release status, deployment history, and Azure Boards progress.

4. **QA and Security Monitoring**
   - Test execution history, failed test reports, security findings, vulnerability summaries, and pending QA activities.

5. **Activity Timeline**
   - Centralized timeline covering requirement changes, task creation/updates, PR creation/merging, releases, QA execution, deployment events, decisions, and automation executions.

6. **Centralized Navigation**
   - Unified access across every module from a single interface.

---

## Module F: Engineering Reports and Insights

A reporting and analytics layer focused on **project health and process improvement**—explicitly **not** simplistic individual developer productivity scoring or surveillance.

### Planned Reports

- **Project-Level Reports:** Project status, requirement completion, open tasks and blockers, release history, QA status, security status.
- **Development Reports:** PR turnaround time, pending reviews, merge activity, release frequency, work item progress.
- **QA Reports:** Test execution trends, failure trends, regression issues, defect patterns, security findings.
- **Workflow Reports:** Automation execution history, failed workflows, pending approvals, notification delivery status.
- **Engineering Insights (AI-assisted):**
  - Repeated bottlenecks and delayed dependencies
  - Projects with increasing QA failures
  - Repeated security issues
  - Areas missing documentation
  - Release risks and process improvement opportunities
