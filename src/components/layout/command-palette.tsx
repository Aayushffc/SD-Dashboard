"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  CalendarClock,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  Rocket,
  Search,
  Settings,
  Sparkles,
  Ticket,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const QUICK_ROUTES = [
  { label: "Overview", group: "Workspace", href: "/dashboard", icon: LayoutDashboard, adminOnly: false },
  { label: "Projects", group: "Workspace", href: "/projects", icon: FolderKanban, adminOnly: false },
  { label: "AI Workspace", group: "PM", href: "/ai", icon: Sparkles, adminOnly: false },
  { label: "Ticket Generator", group: "PM", href: "/tickets", icon: Ticket, adminOnly: false },
  { label: "Testing & QA", group: "Engineering", href: "/qa", icon: FlaskConical, adminOnly: false },
  { label: "Release Management", group: "Engineering", href: "/releases", icon: Rocket, adminOnly: false },
  { label: "Scheduling & Delivery", group: "Engineering", href: "/scheduler", icon: CalendarClock, adminOnly: false },
  { label: "Recent Activities", group: "Platform", href: "/activity", icon: Activity, adminOnly: true },
  { label: "Settings", group: "Platform", href: "/settings", icon: Settings, adminOnly: false },
] as const;

export function CommandPalette({ isAdmin = false }: { isAdmin?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const matches = useMemo(() => {
    const visible = QUICK_ROUTES.filter((r) => !r.adminOnly || isAdmin);
    const q = query.trim().toLowerCase();
    if (!q) return visible;
    return visible.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.group.toLowerCase().includes(q) ||
        r.href.toLowerCase().includes(q)
    );
  }, [query, isAdmin]);

  function navigateTo(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-border/80 bg-card px-2.5 text-xs text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
      >
        <Search className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Search workspace...</span>
        <kbd className="hidden rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
          Ctrl K
        </kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
          <DialogTitle className="sr-only">Quick Jump Navigation</DialogTitle>
          <div className="flex items-center border-b border-border px-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to page..."
              className="h-11 border-0 bg-transparent text-sm shadow-none focus-visible:ring-0"
              autoFocus
            />
          </div>
          <div className="max-h-72 overflow-y-auto p-1.5">
            {matches.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No matching pages.</p>
            ) : (
              matches.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => navigateTo(item.href)}
                    className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium text-foreground">{item.label}</span>
                      <span className="text-[11px] text-muted-foreground">{item.group}</span>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60" />
                  </button>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
