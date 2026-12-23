"use client";

import { useRouter } from "next/navigation";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function DbSetupNotice({ errorMessage }: { errorMessage?: string }) {
  const router = useRouter();

  return (
    <Card className="border-amber-500/30 bg-amber-500/5">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300">
            <WifiOff className="h-4.5 w-4.5" />
          </div>
          <div>
            <CardTitle className="text-base">Workspace Service Unavailable</CardTitle>
            <CardDescription className="text-xs">
              We couldn&apos;t load your workspace data right now. The service may be waking up or momentarily unavailable.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-0 text-xs">
        <p className="text-muted-foreground">
          {errorMessage && !errorMessage.includes("SD-dashboard-BE")
            ? errorMessage
            : "Wait a few seconds and try refreshing this page."}
        </p>
        <Button size="sm" variant="outline" onClick={() => router.refresh()}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Try Again
        </Button>
      </CardContent>
    </Card>
  );
}
