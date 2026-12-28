"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

interface LoginFormProps {
  oauthProviders: {
    github: boolean;
    microsoftEntraId: boolean;
  };
  backendReachable: boolean;
  initialError?: string | null;
}

const SEEDED_ACCOUNTS = [
  { role: "Admin", email: "admin@engops.local", password: "EngOps@2026" },
  { role: "PM", email: "pm@engops.local", password: "EngOps@2026" },
  { role: "Developer", email: "engineer@engops.local", password: "EngOps@2026" },
  { role: "Viewer", email: "viewer@engops.local", password: "EngOps@2026" },
] as const;

function MicrosoftLogo() {
  return (
    <svg viewBox="0 0 21 21" className="mr-2 h-4 w-4 shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

export function LoginForm({
  oauthProviders,
  backendReachable,
  initialError = null,
}: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError("Invalid email or password, or account is inactive.");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      setError("Unable to sign in right now. Please try again in a moment.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleFillAccount(targetEmail: string, targetPassword: string) {
    setError(null);
    setEmail(targetEmail);
    setPassword(targetPassword);
  }

  async function handleOAuthSignIn(provider: "github" | "microsoft-entra-id") {
    setError(null);
    setOauthLoading(provider);
    await signIn(provider, { callbackUrl: "/dashboard" });
  }

  const hasAnyOAuth = oauthProviders.github || oauthProviders.microsoftEntraId;

  return (
    <div className="w-full max-w-[420px] space-y-6 animate-enter">
      {/* Brand Header */}
      <div className="flex flex-col items-center space-y-2 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-logo text-white shadow-sm">
          <Layers className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Sign in to EngOps Hub
          </h1>
          <p className="text-xs text-muted-foreground">
            Centralized engineering operations &amp; delivery workspace
          </p>
        </div>
      </div>

      {/* Main Auth Card */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="space-y-4">
          {!backendReachable && (
            <div className="flex items-start gap-2.5 rounded-lg border border-status-warning/30 bg-status-warning/10 p-3 text-xs text-status-warning">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Workspace service is waking up</p>
                <p className="mt-0.5 text-foreground/80">
                  Please wait a moment before signing in, or refresh the page.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {hasAnyOAuth && (
            <>
              <div className="grid gap-2">
                {oauthProviders.microsoftEntraId && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9.5 w-full font-medium"
                    onClick={() => handleOAuthSignIn("microsoft-entra-id")}
                    disabled={oauthLoading !== null || isLoading}
                  >
                    {oauthLoading === "microsoft-entra-id" ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <MicrosoftLogo />
                    )}
                    Sign in with Microsoft Azure
                  </Button>
                )}
                {oauthProviders.github && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9.5 w-full font-medium"
                    onClick={() => handleOAuthSignIn("github")}
                    disabled={oauthLoading !== null || isLoading}
                  >
                    {oauthLoading === "github" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Sign in with GitHub
                  </Button>
                )}
              </div>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <Separator />
                </div>
                <div className="relative flex justify-center text-[10px] uppercase tracking-wider">
                  <span className="bg-card px-2.5 text-muted-foreground">Or sign in with email</span>
                </div>
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-medium">
                Work Email
              </Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-9 pl-9 text-sm"
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-medium">
                Password
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-9 pl-9 pr-9 text-sm"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2.5 cursor-pointer text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button type="submit" className="h-9 w-full font-medium" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          {/* Compact Quick-Fill Bar */}
          <div className="border-t border-border/70 pt-4">
            <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Quick fill account</span>
              <span className="font-mono">EngOps@2026</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {SEEDED_ACCOUNTS.map((acc) => {
                const isSelected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleFillAccount(acc.email, acc.password)}
                    className={`cursor-pointer rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      isSelected
                        ? "border-brand/40 bg-brand-subtle text-brand-text"
                        : "border-border bg-muted/40 text-foreground hover:bg-muted"
                    }`}
                  >
                    {acc.role}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
