"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiTicketMode } from "@/components/tickets/ai-ticket-mode";
import { TemplateTicketMode } from "@/components/tickets/template-ticket-mode";
import type {
  AiWorkspaceAzureOption,
  AiWorkspaceProject,
  AiWorkspaceRepoOption,
} from "@/lib/services/operations";

export interface TicketGeneratorWorkspaceProps {
  aiConfigured: boolean;
  provider: string;
  model: string;
  projects: AiWorkspaceProject[];
  repositories: AiWorkspaceRepoOption[];
  azureConnections: AiWorkspaceAzureOption[];
  canEdit: boolean;
}

export function TicketGeneratorWorkspace({
  aiConfigured,
  provider,
  model,
  projects,
  repositories,
  azureConnections,
  canEdit,
}: TicketGeneratorWorkspaceProps) {
  const [activeTab, setActiveTab] = useState("ai");

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
        <TabsList className="w-auto border-b-0">
          <TabsTrigger value="ai">AI Generator</TabsTrigger>
          <TabsTrigger value="template">Template Generator</TabsTrigger>
        </TabsList>

        {activeTab === "ai" && (
          <span className="rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            {aiConfigured ? `AI: ${provider} · ${model}` : "AI Not Configured"}
          </span>
        )}
      </div>

      <TabsContent value="ai" className="space-y-8">
        <AiTicketMode
          aiConfigured={aiConfigured}
          projects={projects}
          repositories={repositories}
          azureConnections={azureConnections}
          canEdit={canEdit}
        />
      </TabsContent>

      <TabsContent value="template" className="space-y-8">
        <TemplateTicketMode
          projects={projects}
          azureConnections={azureConnections}
          canEdit={canEdit}
        />
      </TabsContent>
    </Tabs>
  );
}
