import type { UserRole } from "@/lib/domain-types";

export type Permission =
  | "workspace:read"
  | "module:write"
  | "module:delete"
  | "requirement:write"
  | "task:write"
  | "decision:write"
  | "documentation:write"
  | "roadmap:write"
  | "team:manage"
  | "settings:manage"
  | "scheduler:write"
  | "scheduler:approve"
  | "release:write"
  | "release:approve"
  | "integration:write"
  | "qa:write"
  | "qa:approve";

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  ADMIN: new Set<Permission>([
    "workspace:read",
    "module:write",
    "module:delete",
    "requirement:write",
    "task:write",
    "decision:write",
    "documentation:write",
    "roadmap:write",
    "team:manage",
    "settings:manage",
    "scheduler:write",
    "scheduler:approve",
    "release:write",
    "release:approve",
    "integration:write",
    "qa:write",
    "qa:approve",
  ]),
  PROJECT_MANAGER: new Set<Permission>([
    "workspace:read",
    "module:write",
    "requirement:write",
    "task:write",
    "decision:write",
    "documentation:write",
    "roadmap:write",
    "scheduler:write",
    "scheduler:approve",
    "release:write",
    "release:approve",
    "integration:write",
    "qa:write",
    "qa:approve",
  ]),
  TEAM_MEMBER: new Set<Permission>([
    "workspace:read",
    "module:write",
    "requirement:write",
    "task:write",
    "decision:write",
    "documentation:write",
    "qa:write",
  ]),
  VIEWER: new Set<Permission>(["workspace:read"]),
};

export type RbacSubject =
  | UserRole
  | {
      role?: UserRole | null;
      permissions?: string[] | null;
    }
  | undefined
  | null;

export function deriveRoleFromPermissions(permissions?: string[] | null): UserRole {
  if (!permissions || permissions.length === 0) return "TEAM_MEMBER";
  const set = new Set(permissions);
  if (set.has("settings:manage") || set.has("team:manage")) return "ADMIN";
  if (
    set.has("roadmap:write") ||
    set.has("scheduler:approve") ||
    set.has("release:approve") ||
    set.has("integration:write")
  ) {
    return "PROJECT_MANAGER";
  }
  if (
    set.has("module:write") ||
    set.has("requirement:write") ||
    set.has("task:write")
  ) {
    return "TEAM_MEMBER";
  }
  return "VIEWER";
}

export function hasPermission(subject: RbacSubject, permission: Permission): boolean {
  if (!subject) return false;
  if (typeof subject === "string") {
    return ROLE_PERMISSIONS[subject]?.has(permission) ?? false;
  }
  if (Array.isArray(subject.permissions) && subject.permissions.length > 0) {
    return subject.permissions.includes(permission);
  }
  if (!subject.role) return false;
  return ROLE_PERMISSIONS[subject.role]?.has(permission) ?? false;
}

export function canEditWorkspace(subject: RbacSubject): boolean {
  return hasPermission(subject, "module:write");
}

export function isAdmin(subject: RbacSubject): boolean {
  if (!subject) return false;
  if (
    typeof subject !== "string" &&
    Array.isArray(subject.permissions) &&
    subject.permissions.length > 0
  ) {
    return (
      subject.permissions.includes("settings:manage") ||
      subject.permissions.includes("team:manage")
    );
  }
  const role = typeof subject === "string" ? subject : subject.role;
  return role === "ADMIN";
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Admin",
  PROJECT_MANAGER: "Project Manager",
  TEAM_MEMBER: "Developer",
  VIEWER: "Viewer",
};
