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
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function hasPermission(
  permissions: readonly string[] | undefined | null,
  permission: Permission,
): boolean {
  return Boolean(permissions?.includes(permission));
}

export function canEditWorkspace(
  permissions: readonly string[] | undefined | null,
): boolean {
  return hasPermission(permissions, "module:write");
}

export function isAdmin(permissions: readonly string[] | undefined | null): boolean {
  return hasPermission(permissions, "settings:manage");
}