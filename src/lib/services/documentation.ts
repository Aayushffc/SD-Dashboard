import { apiGet } from '@/lib/api-client';
import { requireAuthSession } from '@/lib/session';
import type { DocumentListItem } from '@/components/documentation/documentation-workspace';

export interface DocumentationDataResponse {
  documents: DocumentListItem[];
  projects: { id: string; code: string; name: string }[];
  modules: { id: string; code: string; name: string }[];
}

export interface AiContextDataResponse {
  projects: {
    id: string;
    code: string;
    name: string;
    _count: { repositories: number; azureWorkItems: number; documents: number };
  }[];
  reposWithReadme: number;
  docsCount: number;
  workItemsCount: number;
  aiConfigured: boolean;
}

export type EmailProviderOption = 'NONE' | 'SMTP' | 'RESEND';

export interface SettingsDataResponse {
  workspace: {
    id: string;
    workspaceName: string;
    currentPhase: string;
    description: string | null;
    defaultTimezone: string;
    activeEmailProvider: EmailProviderOption;
    smtpEnabled: boolean;
    resendEnabled: boolean;
  };
  users: {
    id: string;
    name: string;
    email: string;
    roles: { id: string; name: string; isActive: boolean }[];
    designation: string | null;
    isActive: boolean;
  }[];
  roles: { id: string; name: string; isSystem: boolean; isActive: boolean }[];
  envStatus: {
    githubOAuth: boolean;
    githubToken: boolean;
    azureOAuth?: boolean;
    azurePat: boolean;
    azureOrg: string | null;
    groqConfigured: boolean;
    groqModel: string;
    smtpConfigured: boolean;
    smtpFrom: string | null;
    resendConfigured: boolean;
    resendFrom: string | null;
    teamsWebhookConfigured: boolean;
  };
}

export async function getDocumentationData(): Promise<DocumentationDataResponse> {
  const session = await requireAuthSession();
  return apiGet<DocumentationDataResponse>('/documentation', session.accessToken);
}

export async function getAiWorkspaceContextData(): Promise<AiContextDataResponse> {
  const session = await requireAuthSession();
  return apiGet<AiContextDataResponse>('/documentation/ai-context', session.accessToken);
}

export async function getSettingsData(): Promise<SettingsDataResponse> {
  const session = await requireAuthSession();
  return apiGet<SettingsDataResponse>('/settings', session.accessToken);
}
