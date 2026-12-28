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
  return (
    hasPermission(subject, "settings:manage") ||
    hasPermission(subject, "team:manage")
  );
}
