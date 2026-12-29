"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Activity,
  CalendarClock,
  ChevronDown,
  FlaskConical,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Settings,
  Sparkles,
  Sun,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "@/components/layout/theme-provider";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { label: "Projects", href: "/projects", icon: FolderKanban },
    ],
  },
  {
    id: "pm",
    label: "PM",
    items: [
      { label: "AI Workspace", href: "/ai", icon: Sparkles },
      { label: "Ticket Generator", href: "/tickets", icon: Ticket },
    ],
  },
  {
    id: "engineering",
    label: "Engineering",
    items: [
      { label: "Testing & QA", href: "/qa", icon: FlaskConical },
      { label: "Release Management", href: "/releases", icon: Rocket },
      { label: "Scheduling & Delivery", href: "/scheduler", icon: CalendarClock },
    ],
  },
  {
    id: "platform",
    label: "Platform",
    items: [
      { label: "Recent Activities", href: "/activity", icon: Activity, adminOnly: true },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

export interface SidebarUserProps {
  name: string;
  email: string;
  roles: string[];
  designation?: string | null;
  isAdmin?: boolean;
}

function roleLabel(roles: string[]): string {
  return roles.length > 0 ? roles.join(", ") : "Member";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function SidebarNav({
  user,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}: {
  user: SidebarUserProps;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div className="flex h-full w-[244px] flex-col bg-sidebar text-sidebar-foreground select-none">
      {/* Brand header — seamless top without cutting line */}
      <div className="flex h-14 shrink-0 items-center justify-between px-3 pt-1">
        <div className="flex min-w-0 items-center gap-2.5">
          {collapsed && onToggleCollapse ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="flex h-9 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : (
            <Link
              href="/dashboard"
              className="flex h-9 w-10 shrink-0 items-center justify-center"
              aria-label="EngOps Hub"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-logo text-white shadow-xs">
                <Layers className="h-3.5 w-3.5" />
              </div>
            </Link>
          )}

          <div
            className={cn(
              "min-w-0 transition-opacity duration-150",
              collapsed ? "pointer-events-none opacity-0" : "opacity-100"
            )}
          >
            <p className="truncate text-[13px] font-semibold tracking-tight text-foreground">
              EngOps Hub
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              Engineering Operations
            </p>
          </div>
        </div>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn(
              "flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-all duration-150 hover:bg-muted/70 hover:text-foreground",
              collapsed ? "pointer-events-none opacity-0" : "opacity-100"
            )}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Navigation Sections */}
      <nav
        className={cn(
          "flex-1 overflow-y-auto overflow-x-hidden px-3 py-3",
          collapsed ? "space-y-2" : "space-y-5"
        )}
        aria-label="Primary Navigation"
      >
        {NAV_SECTIONS.map((section) => (
          <div key={section.id} className="space-y-1">
            {!collapsed && (
              <div className="flex h-5 items-center px-3">
                <span className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
                  {section.label}
                </span>
              </div>
            )}
            <ul className="space-y-0.5">
              {section.items
                .filter((item) => !item.adminOnly || Boolean(user.isAdmin))
                .map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-label={item.label}
                      className={cn(
                        "flex h-8.5 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors duration-150",
                        isActive
                          ? "bg-brand-subtle font-medium text-brand-text"
                          : "font-normal text-foreground/75 hover:bg-muted/70 hover:text-foreground"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive ? "text-brand-text" : "text-muted-foreground"
                        )}
                      />
                      <span
                        className={cn(
                          "truncate whitespace-nowrap transition-opacity duration-150",
                          collapsed ? "pointer-events-none opacity-0" : "opacity-100"
                        )}
                      >
                        {item.label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom Theme Toggle & Account Area */}
      <div className="space-y-1.5 border-t border-sidebar-border/80 p-3">
        <button
          type="button"
          onClick={toggleTheme}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-8.5 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-[12.5px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
        >
          {isDark ? (
            <Sun className="h-4 w-4 shrink-0" />
          ) : (
            <Moon className="h-4 w-4 shrink-0" />
          )}
          <span
            className={cn(
              "whitespace-nowrap transition-opacity duration-150",
              collapsed ? "pointer-events-none opacity-0" : "opacity-100"
            )}
          >
            {isDark ? "Light Mode" : "Dark Mode"}
          </span>
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title={collapsed ? `${user.name} (${roleLabel(user.roles)})` : undefined}
              className="flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-left transition-colors hover:bg-muted/60"
            >
              <Avatar className="h-7 w-7 shrink-0 border border-border">
                <AvatarFallback className="bg-brand-subtle text-[11px] font-semibold text-brand-text">
                  {getInitials(user.name)}
                </AvatarFallback>
              </Avatar>
              <div
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 transition-opacity duration-150",
                  collapsed ? "pointer-events-none opacity-0" : "opacity-100"
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-foreground">{user.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {roleLabel(user.roles)}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-0.5">
                <p className="text-sm font-medium leading-none">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => void signOut({ callbackUrl: "/login" })}
              className="cursor-pointer text-destructive focus:text-destructive"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
