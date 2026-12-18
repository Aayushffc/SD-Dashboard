import type { UserRole } from "@/generated/prisma/enums";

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
  | "settings:manage";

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
  ]),
  PROJECT_MANAGER: new Set<Permission>([
    "workspace:read",
    "module:write",
    "requirement:write",
    "task:write",
    "decision:write",
    "documentation:write",
    "roadmap:write",
  ]),
  TEAM_MEMBER: new Set<Permission>([
    "workspace:read",
    "module:write",
    "requirement:write",
    "task:write",
    "decision:write",
    "documentation:write",
  ]),
  VIEWER: new Set<Permission>(["workspace:read"]),
};

export function hasPermission(role: UserRole | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function canEditWorkspace(role: UserRole | undefined | null): boolean {
  return hasPermission(role, "module:write");
}

export function isAdmin(role: UserRole | undefined | null): boolean {
  return role === "ADMIN";
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Admin",
  PROJECT_MANAGER: "Project Manager",
  TEAM_MEMBER: "Team Member",
  VIEWER: "Viewer",
};
