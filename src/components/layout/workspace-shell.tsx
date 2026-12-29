"use client";

import { useState, useSyncExternalStore } from "react";
import { Layers, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SidebarNav, type SidebarUserProps } from "@/components/layout/sidebar-nav";
import { CommandPalette } from "@/components/layout/command-palette";
import { cn } from "@/lib/utils";

const SIDEBAR_STORAGE_KEY = "engops-sidebar-collapsed";
const SIDEBAR_EVENT = "engops-sidebar-change";

function subscribeSidebar(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(SIDEBAR_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(SIDEBAR_EVENT, cb);
  };
}

export function WorkspaceShell({
  user,
  children,
}: {
  user: SidebarUserProps;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarCollapsed = useSyncExternalStore(
    subscribeSidebar,
    () => window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true",
    () => false,
  );
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  function toggleSidebar() {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(!sidebarCollapsed));
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Viewport-Pinned Desktop Sidebar — never scrolls with page content */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden overflow-hidden border-r border-sidebar-border bg-sidebar md:block",
          hydrated && "transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          sidebarCollapsed ? "w-16" : "w-[244px]"
        )}
      >
        <SidebarNav
          user={user}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebar}
        />
      </aside>

      {/* Main Content Column offset cleanly by sidebar width */}
      <div
        className={cn(
          "flex min-h-screen min-w-0 flex-1 flex-col",
          hydrated && "transition-[padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          sidebarCollapsed ? "md:pl-16" : "md:pl-[244px]"
        )}
      >
        {/* Solid/frosted top bar with subtle border so scrolled content never bleeds weirdly */}
        <header className="sticky top-0 z-20 hidden h-13 items-center justify-between border-b border-border/70 bg-card/95 px-8 backdrop-blur-md md:flex">
          <div className="text-xs font-medium text-muted-foreground">
            Engineering Command Center
          </div>

          <div className="flex items-center gap-2.5">
            <CommandPalette isAdmin={Boolean(user.isAdmin)} />
            <span className="rounded-md border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              {user.roles.length > 0 ? user.roles.join(", ") : "Member"}
            </span>
          </div>
        </header>

        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-13 items-center justify-between border-b border-border/70 bg-card/95 px-4 backdrop-blur-md md:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-logo text-white">
              <Layers className="h-3.5 w-3.5" />
            </div>
            <span className="text-sm font-semibold">EngOps Hub</span>
          </div>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Open navigation menu">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[244px] p-0">
              <SheetTitle className="sr-only">Workspace Navigation</SheetTitle>
              <SidebarNav user={user} onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pb-12 pt-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
