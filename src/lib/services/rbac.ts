import { apiGet } from '@/lib/api-client';
import { requireAuthSession } from '@/lib/session';

export interface RbacPermission {
  id: string;
  key: string;
  description: string | null;
  module: string;
}

export interface RbacPermissionGroup {
  module: string;
  permissions: RbacPermission[];
}

export interface RbacRole {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  permissionKeys: string[];
  _count: { permissions: number; users: number };
}

export interface RbacData {
  roles: RbacRole[];
  permissionGroups: RbacPermissionGroup[];
}

export async function getRbacData(): Promise<RbacData> {
  const session = await requireAuthSession();
  const [roles, permissionGroups] = await Promise.all([
    apiGet<RbacRole[]>('/roles', session.accessToken),
    apiGet<RbacPermissionGroup[]>('/permissions', session.accessToken),
  ]);
  return { roles, permissionGroups };
}
