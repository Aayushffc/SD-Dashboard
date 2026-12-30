/** Permission keys are supplied by the backend permission catalogue. */
export type Permission = string;

export type PermissionSubject =
  | readonly string[]
  | { permissions?: readonly string[] | null }
  | null
  | undefined;

function permissionsOf(subject: PermissionSubject): readonly string[] {
  if (subject && typeof subject === "object" && "permissions" in subject) {
    return subject.permissions ?? [];
  }
  if (Array.isArray(subject)) return subject;
  return [];
}

export function hasPermission(subject: PermissionSubject, permission: Permission): boolean {
  return permissionsOf(subject).includes(permission);
}

export function canEditWorkspace(subject: PermissionSubject): boolean {
  return hasPermission(subject, "module:write");
}

export function isAdmin(subject: PermissionSubject): boolean {
  return hasPermission(subject, "settings:manage");
}

const PERMISSION_LABELS: Record<string, string> = {
  "workspace:read": "View Workspace",
  "module:write": "Create & Edit Projects",
  "documentation:write": "Edit Documentation",
  "integration:write": "Connect Tools & Run AI",
  "qa:write": "Manage QA & Test Runs",
  "release:write": "Create & Edit Releases",
  "release:approve": "Publish & Delete Releases",
  "scheduler:write": "Manage Schedules & Rules",
  "scheduler:approve": "Approve & Cancel Deliveries",
  "team:manage": "Manage Users & Roles",
  "settings:manage": "Manage Workspace Settings",
};

const MODULE_LABELS: Record<string, string> = {
  workspace: "Workspace Access",
  projects: "Projects",
  documentation: "Documentation",
  integrations: "Integrations & AI",
  qa: "Testing & QA",
  releases: "Release Management",
  scheduler: "Scheduling & Delivery",
  users: "Team Access",
  settings: "Workspace Settings",
};

export function getPermissionLabel(key: string): string {
  return PERMISSION_LABELS[key] ?? key;
}

export function getPermissionModuleLabel(moduleName: string): string {
  return MODULE_LABELS[moduleName.toLowerCase()] ?? moduleName;
}
