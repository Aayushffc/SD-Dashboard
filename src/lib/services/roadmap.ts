import { apiGet } from '@/lib/api-client';
import { requireAuthSession } from '@/lib/session';
import type {
  RoadmapModuleOption,
  RoadmapReleaseItem,
} from '@/components/roadmap/roadmap-workspace';

export interface RoadmapDataResponse {
  releases: RoadmapReleaseItem[];
  allModules: RoadmapModuleOption[];
}

export async function getRoadmapData(): Promise<RoadmapDataResponse> {
  const session = await requireAuthSession();
  return apiGet<RoadmapDataResponse>('/roadmap', session.accessToken);
}
