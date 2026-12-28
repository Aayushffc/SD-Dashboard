import { apiGet, BackendApiError } from '@/lib/api-client';
import { requireAuthSession } from '@/lib/session';
import type { ModuleListItem } from '@/components/modules/modules-catalogue';
import type { ModuleDetailData } from '@/components/modules/module-detail-workspace';

export interface ModulesListResponse {
  modules: ModuleListItem[];
  users: { id: string; name: string; roleAssignments: { role: { id: string; name: string } }[] }[];
  releases: { id: string; code: string; name: string }[];
}

export interface ModuleDetailResponse {
  module: ModuleDetailData | null;
  users: { id: string; name: string; roleAssignments: { role: { id: string; name: string } }[] }[];
  releases: { id: string; code: string; name: string }[];
}

export async function getModulesList(): Promise<ModulesListResponse> {
  const session = await requireAuthSession();
  return apiGet<ModulesListResponse>('/modules', session.accessToken);
}

export async function getModuleDetail(idOrSlug: string): Promise<ModuleDetailResponse> {
  const session = await requireAuthSession();
  try {
    return await apiGet<ModuleDetailResponse>(
      `/modules/${encodeURIComponent(idOrSlug)}`,
      session.accessToken,
    );
  } catch (err) {
    if (err instanceof BackendApiError && err.statusCode === 404) {
      return { module: null, users: [], releases: [] };
    }
    throw err;
  }
}
