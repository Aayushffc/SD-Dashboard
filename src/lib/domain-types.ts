export type UserRole = 'ADMIN' | 'PROJECT_MANAGER' | 'TEAM_MEMBER' | 'VIEWER';

export type ModuleStatus =
  | 'PROPOSED'
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'COMPLETED'
  | 'ON_HOLD';

export type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type ReleaseStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'ON_HOLD';

export type MilestoneStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'DELAYED';

export type RequirementType =
  | 'FUNCTIONAL'
  | 'NON_FUNCTIONAL'
  | 'TECHNICAL'
  | 'SECURITY'
  | 'INFRASTRUCTURE'
  | 'INTEGRATION'
  | 'UX_UI';

export type RequirementStatus =
  | 'DRAFT'
  | 'PROPOSED'
  | 'APPROVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED';

export type TaskHierarchyType =
  | 'EPIC'
  | 'FEATURE'
  | 'STORY'
  | 'TASK'
  | 'SUBTASK';

export type TaskStatus =
  | 'BACKLOG'
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'COMPLETED';

export type DocumentCategory =
  | 'PRODUCT_OVERVIEW'
  | 'PLATFORM_ARCHITECTURE'
  | 'TECHNOLOGY_STACK'
  | 'DATABASE_DESIGN'
  | 'API_DOCUMENTATION'
  | 'MODULE_SPECIFICATIONS'
  | 'INTEGRATION_DOCUMENTATION'
  | 'SECURITY_ARCHITECTURE'
  | 'DEVELOPMENT_GUIDELINES'
  | 'DEPLOYMENT_DOCUMENTATION';

export type DecisionStatus =
  | 'PROPOSED'
  | 'UNDER_DISCUSSION'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUPERSEDED';

export type ActivityAction =
  | 'MODULE_CREATED'
  | 'MODULE_UPDATED'
  | 'SUBMODULE_CREATED'
  | 'SUBMODULE_UPDATED'
  | 'SUBMODULE_DELETED'
  | 'REQUIREMENT_CREATED'
  | 'REQUIREMENT_UPDATED'
  | 'TASK_CREATED'
  | 'TASK_UPDATED'
  | 'TASK_COMPLETED'
  | 'TASK_DELETED'
  | 'ROADMAP_UPDATED'
  | 'MILESTONE_COMPLETED'
  | 'DOCUMENTATION_CREATED'
  | 'DOCUMENTATION_UPDATED'
  | 'DECISION_RECORDED'
  | 'TEAM_MEMBER_UPDATED'
  | 'IDEA_CREATED'
  | 'WORKFLOW_CREATED';

export type ProjectStatus = 'ACTIVE' | 'PLANNING' | 'MAINTENANCE' | 'ARCHIVED';

export type WorkflowStatus = 'DRAFT' | 'ACTIVE' | 'UNDER_REVIEW' | 'ARCHIVED';
