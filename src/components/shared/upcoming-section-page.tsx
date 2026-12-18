import Link from "next/link";
import { ArrowLeft, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";

interface UpcomingSectionPageProps {
  title: string;
  description: string;
  breadcrumbGroup: string;
  recordCountLabel?: string;
  recordCount?: number | null;
  plannedCapabilities: string[];
}

export function UpcomingSectionPage({
  title,
  description,
  breadcrumbGroup,
  recordCountLabel,
  recordCount,
  plannedCapabilities,
}: UpcomingSectionPageProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={[{ label: breadcrumbGroup, href: "/dashboard" }, { label: title }]}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back to Overview
            </Link>
          </Button>
        }
      />

      <Card className="border-border/80">
        <CardHeader>
          <CardTitle className="text-base">Scheduled for Next Implementation Iteration</CardTitle>
          <CardDescription>
            The Prisma database schema and navigation route for this section are in place; full interactive UI will be added in the next iteration.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {typeof recordCount === "number" && recordCountLabel && (
            <div className="inline-flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5 text-xs">
              <Database className="h-3.5 w-3.5 text-muted-foreground" />
              <span>
                <strong className="font-semibold">{recordCount}</strong> {recordCountLabel} stored in PostgreSQL
              </span>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Planned Capabilities
            </p>
            <ul className="mt-2 grid gap-1.5 text-sm text-muted-foreground sm:grid-cols-2">
              {plannedCapabilities.map((cap) => (
                <li key={cap} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
