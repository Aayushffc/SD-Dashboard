import type { UserRole } from "@/lib/domain-types";

export const PERMISSIONS = [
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
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  ADMIN: new Set<Permission>(PERMISSIONS),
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
  | readonly string[]
  | {
      role?: UserRole | null;
      permissions?: readonly string[] | null;
    }
  | undefined
  | null;

export function deriveRoleFromPermissions(permissions?: readonly string[] | null): UserRole {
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
  if (Array.isArray(subject)) {
    return subject.includes(permission);
  }
  if (typeof subject === "string") {
    return ROLE_PERMISSIONS[subject]?.has(permission) ?? false;
  }
  const obj = subject as { role?: UserRole | null; permissions?: readonly string[] | null };
  if (Array.isArray(obj.permissions) && obj.permissions.length > 0) {
    return obj.permissions.includes(permission);
  }
  if (!obj.role) return false;
  return ROLE_PERMISSIONS[obj.role]?.has(permission) ?? false;
}

export function canEditWorkspace(subject: RbacSubject): boolean {
  return hasPermission(subject, "module:write");
}

export function isAdmin(subject: RbacSubject): boolean {
  if (!subject) return false;
  if (Array.isArray(subject)) {
    return subject.includes("settings:manage") || subject.includes("team:manage");
  }
  if (typeof subject === "string") {
    return subject === "ADMIN";
  }
  const obj = subject as { role?: UserRole | null; permissions?: readonly string[] | null };
  if (Array.isArray(obj.permissions) && obj.permissions.length > 0) {
    return (
      obj.permissions.includes("settings:manage") ||
      obj.permissions.includes("team:manage")
    );
  }
  return obj.role === "ADMIN";
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Admin",
  PROJECT_MANAGER: "Project Manager",
  TEAM_MEMBER: "Developer",
  VIEWER: "Viewer",
};
