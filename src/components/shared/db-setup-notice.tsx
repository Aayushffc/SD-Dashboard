import { Server, Terminal } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function DbSetupNotice({ errorMessage }: { errorMessage?: string }) {
  return (
    <Card className="border-amber-500/40 bg-amber-500/5">
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <Server className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-base">Backend API Connection Required</CardTitle>
            <CardDescription>
              Start the NestJS backend (<code className="font-mono">SD-dashboard-BE</code>) to load workspace data.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {errorMessage && (
          <p className="rounded-md border border-border bg-background px-3 py-2 font-mono text-xs text-muted-foreground">
            {errorMessage}
          </p>
        )}
        <div className="space-y-1.5 rounded-md border border-border bg-background p-3 font-mono text-xs">
          <div className="flex items-center gap-1.5 font-sans text-xs font-medium text-foreground">
            <Terminal className="h-3.5 w-3.5" />
            <span>Start backend</span>
          </div>
          <p className="text-muted-foreground">cd ..\SD-dashboard-BE</p>
          <p className="text-muted-foreground">npm run start:dev</p>
        </div>
      </CardContent>
    </Card>
  );
}
