import { Database, Terminal } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function DbSetupNotice({ errorMessage }: { errorMessage?: string }) {
  return (
    <Card className="border-amber-500/40 bg-amber-500/5">
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-base">PostgreSQL Connection Required</CardTitle>
            <CardDescription>
              Configure your database connection to load live workspace data.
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
            <span>Setup commands</span>
          </div>
          <p className="text-muted-foreground">1. Copy .env.example to .env and set DATABASE_URL &amp; AUTH_SECRET</p>
          <p className="text-muted-foreground">2. npm run db:push</p>
          <p className="text-muted-foreground">3. npm run db:seed</p>
        </div>
      </CardContent>
    </Card>
  );
}
