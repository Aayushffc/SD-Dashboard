import { apiGet } from "@/lib/api-client";
import { requireAuthSession } from "@/lib/session";
import type { DeliveryChannelType } from "@/lib/services/scheduler";

export type ProjectReleaseType =
  | "MAJOR"
  | "MINOR"
  | "PATCH"
  | "HOTFIX"
  | "BETA"
  | "INTERNAL";

export type ProjectReleaseEnvironment =
  | "DEVELOPMENT"
  | "STAGING"
  | "PRODUCTION"
  | "INTERNAL";

export type ProjectReleaseStatus =
  | "DRAFT"
  | "COLLECTING_CHANGES"
  | "NOTES_GENERATED"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "READY_TO_PUBLISH"
  | "PUBLISHED"
  | "PARTIALLY_PUBLISHED"
  | "ARCHIVED";

export type DeploymentState = "NOT_DEPLOYED" | "DEPLOYING" | "DEPLOYED" | "FAILED";
export type QaSignOffStatus = "NOT_REQUESTED" | "PENDING" | "PASSED" | "FAILED";

export type ReleaseChangeCategory =
  | "NEW_FEATURES"
  | "IMPROVEMENTS"
  | "BUG_FIXES"
  | "PERFORMANCE"
  | "SECURITY"
  | "INFRASTRUCTURE"
  | "BREAKING_CHANGES"
  | "DEPRECATED"
  | "KNOWN_ISSUES"
  | "INTERNAL_CHANGES";

export type ReleaseChangeSourceType =
  | "GITHUB_PR"
  | "GITHUB_COMMIT"
  | "AZURE_WORK_ITEM"
  | "MANUAL"
  | "CICD";

export type ReleaseNoteAudience =
  | "TECHNICAL"
  | "BUSINESS"
  | "USER_FACING"
  | "INTERNAL"
  | "EXECUTIVE";

export type ReleaseNoteVisibility = "INTERNAL_ONLY" | "PUBLIC";

export type ReleasePublicationStatus =
  | "QUEUED"
  | "PUBLISHING"
  | "PUBLISHED"
  | "FAILED"
  | "PARTIALLY_PUBLISHED"
  | "AWAITING_APPROVAL"
  | "CANCELLED";

export type ReleasePublishTarget =
  | "INTERNAL_CHANGELOG"
  | "GITHUB_RELEASE"
  | "EMAIL"
  | "MICROSOFT_TEAMS"
  | "DASHBOARD";

export interface ReleaseProjectRef {
  id: string;
  code: string;
  name: string;
  repositories?: Array<{ id: string; fullName: string; defaultBranch: string }>;
}

export interface ReleaseSummaryItem {
  id: string;
  name: string;
  version: string;
  releaseType: ProjectReleaseType;
  environment: ProjectReleaseEnvironment;
  status: ProjectReleaseStatus;
  deploymentStatus: DeploymentState;
  qaSignOffStatus?: QaSignOffStatus;
  qaSummary?: string | null;
  linkedRequirements?: string[];
  sourceBranch: string | null;
  previousVersion: string | null;
  targetTag: string | null;
  plannedDate: string | null;
  deployedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  project: { id: string; code: string; name: string };
  repository: { id: string; fullName: string; defaultBranch: string } | null;
  owner: { id: string; name: string; email: string } | null;
  notes: Array<{
    id: string;
    audience: ReleaseNoteAudience;
    visibility: ReleaseNoteVisibility;
    title: string;
    summary: string;
    markdownContent: string;
    versionNumber: number;
    isApproved: boolean;
    approvedVersion: number | null;
    lastGeneratedAt: string | null;
  }>;
  publications: Array<{
    id: string;
    targetType: ReleasePublishTarget;
    targetName: string;
    status: ReleasePublicationStatus;
    externalUrl: string | null;
    publishedAt: string | null;
  }>;
  _count: {
    changes: number;
    notes: number;
    publications: number;
    approvals: number;
  };
}

export interface ReleaseTemplateRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  releaseType: ProjectReleaseType | null;
  defaultAudience: ReleaseNoteAudience;
  categories: ReleaseChangeCategory[];
  templateBody: string;
  requireApproval: boolean;
  isSystem: boolean;
  project: { id: string; code: string; name: string } | null;
}

export interface ReleaseChangeRecord {
  id: string;
  sourceType: ReleaseChangeSourceType;
  category: ReleaseChangeCategory;
  aiSuggestedCategory: ReleaseChangeCategory | null;
  visibility: ReleaseNoteVisibility;
  title: string;
  description: string | null;
  aiSummary: string | null;
  author: string | null;
  externalRef: string | null;
  externalUrl: string | null;
  commitSha: string | null;
  prNumber: number | null;
  workItemId: number | null;
  isManual: boolean;
  isExcluded: boolean;
  createdAt?: string;
}

export interface ReleaseNoteVersionRecord {
  id: string;
  versionNumber: number;
  title: string;
  summary: string;
  markdownContent: string;
  changeSummary: string | null;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
}

export interface ReleaseNoteRecord {
  id: string;
  audience: ReleaseNoteAudience;
  visibility: ReleaseNoteVisibility;
  title: string;
  summary: string;
  markdownContent: string;
  versionNumber: number;
  isApproved: boolean;
  approvedVersion: number | null;
  lastGeneratedAt: string | null;
  template: { id: string; name: string } | null;
  editedBy: { id: string; name: string } | null;
  versions: ReleaseNoteVersionRecord[];
}

export interface ReleaseApprovalRecord {
  id: string;
  noteVersion: number;
  decision: "PENDING" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";
  comment: string | null;
  decidedAt: string | null;
  createdAt: string;
  reviewer: { id: string; name: string } | null;
}

export interface ReleasePublicationRecord {
  id: string;
  noteVersion: number;
  targetType: ReleasePublishTarget;
  targetName: string;
  schedulerExecutionId: string | null;
  status: ReleasePublicationStatus;
  externalUrl: string | null;
  providerResponse: string | null;
  errorMessage: string | null;
  attemptCount: number;
  publishedAt: string | null;
  createdAt: string;
  destination: {
    id: string;
    name: string;
    channelType: DeliveryChannelType;
  } | null;
  publishedBy: { id: string; name: string } | null;
}

export interface ReleaseDetailRecord
  extends Omit<ReleaseSummaryItem, "notes" | "publications" | "_count"> {
  commitRange: string | null;
  buildNumber: string | null;
  deploymentUrl: string | null;
  changesSnapshotAt: string | null;
  previousRelease: { id: string; name: string; version: string; targetTag: string | null } | null;
  changes: ReleaseChangeRecord[];
  notes: ReleaseNoteRecord[];
  approvals: ReleaseApprovalRecord[];
  publications: ReleasePublicationRecord[];
  activities: Array<{
    id: string;
    action: string;
    summary: string;
    createdAt: string;
    actor: { id: string; name: string } | null;
  }>;
}

export interface ReleaseDestinationRef {
  id: string;
  name: string;
  channelType: DeliveryChannelType;
  project: { id: string; code: string; name: string } | null;
}

export interface ReleasesWorkspaceData {
  stats: {
    total: number;
    drafts: number;
    awaitingApproval: number;
    published: number;
  };
  groqConfigured: boolean;
  releases: ReleaseSummaryItem[];
  templates: ReleaseTemplateRecord[];
  projects: ReleaseProjectRef[];
  repositories: Array<{
    id: string;
    fullName: string;
    defaultBranch: string;
    projectId: string;
    project?: { id: string; code: string; name: string };
    autoReleaseOnPush?: boolean;
    autoReleaseBranches?: string[];
    autoPublishToGitHub?: boolean;
    autoReleaseNotify?: boolean;
    autoReleaseDestinationIds?: string[];
    githubWebhookId?: string | null;
  }>;
  destinations: ReleaseDestinationRef[];
  automationRules?: Array<{
    id: string;
    name: string;
    eventType: string;
    isActive: boolean;
    projectId: string | null;
    destinations: Array<{
      destination: { id: string; name: string; channelType: DeliveryChannelType };
    }>;
  }>;
}

export interface RepositoryRefsResponse {
  repositoryId: string;
  fullName: string;
  defaultBranch: string;
  branches: string[];
  tags: string[];
}

export interface LatestMergedPrResponse {
  repositoryId: string;
  projectId: string;
  fullName: string;
  defaultBranch: string;
  branches: string[];
  tags: string[];
  selectedBranch: string;
  page?: number;
  hasMorePrs?: boolean;
  hasMoreCommits?: boolean;
  latestPr: {
    number: number;
    title: string;
    body: string;
    author: string;
    labels: string[];
    htmlUrl: string;
    headBranch: string;
    baseBranch: string;
    mergedAt: string | null;
    mergeCommitSha: string | null;
    commits: Array<{ sha: string; message: string; author: string; htmlUrl: string }>;
  } | null;
  recentMergedPrs: Array<{
    number: number;
    title: string;
    author: string;
    headBranch: string;
    baseBranch: string;
    mergedAt: string | null;
    mergeCommitSha: string | null;
    htmlUrl: string;
  }>;
  recentCommits: Array<{
    sha: string;
    shortSha: string;
    message: string;
    fullMessage: string;
    author: string;
    date: string | null;
    htmlUrl: string;
  }>;
  linkedWorkItems: Array<{
    externalId: number;
    title: string;
    workItemType: string;
    state: string;
    assignedTo: string | null;
    url: string | null;
  }>;
}

export interface GitHubReleaseItem {
  id: number;
  tagName: string;
  name: string;
  body: string;
  draft: boolean;
  prerelease: boolean;
  htmlUrl: string;
  publishedAt: string;
  createdAt: string;
  targetCommitish: string;
  author: string;
}

export interface GitHubReleasesResponse {
  repositoryId: string;
  fullName: string;
  page: number;
  hasMore: boolean;
  releases: GitHubReleaseItem[];
}

export async function getReleasesWorkspaceData(): Promise<ReleasesWorkspaceData> {
  const session = await requireAuthSession();
  return apiGet<ReleasesWorkspaceData>("/releases", session.accessToken);
}

export async function getReleaseDetailWorkspaceData(id: string): Promise<{
  release: ReleaseDetailRecord;
  workspace: ReleasesWorkspaceData;
}> {
  const session = await requireAuthSession();
  const [release, workspace] = await Promise.all([
    apiGet<ReleaseDetailRecord>(`/releases/${id}`, session.accessToken),
    apiGet<ReleasesWorkspaceData>("/releases", session.accessToken),
  ]);
  return { release, workspace };
}
