"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Layers, Loader2, Lock, Mail, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

interface LoginFormProps {
  oauthProviders: {
    github: boolean;
    microsoftEntraId: boolean;
  };
  databaseConfigured: boolean;
}

const SEEDED_ACCOUNTS = [
  { role: "Admin", email: "admin@engops.local", password: "EngOps@2026" },
  { role: "PM", email: "pm@engops.local", password: "EngOps@2026" },
  { role: "Member", email: "engineer@engops.local", password: "EngOps@2026" },
  { role: "Viewer", email: "viewer@engops.local", password: "EngOps@2026" },
] as const;

export function LoginForm({ oauthProviders, databaseConfigured }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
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
      setError("Unable to sign in. Verify database connection and try again.");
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
    setOauthLoading(provider);
    await signIn(provider, { callbackUrl: "/dashboard" });
  }

  const hasAnyOAuth = oauthProviders.github || oauthProviders.microsoftEntraId;

  return (
    <div className="w-full max-w-md space-y-4 animate-enter">
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="space-y-3 border-b border-border/70 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Phase 0 Workspace
              </p>
              <CardTitle className="text-lg font-semibold tracking-tight">
                Engineering Operations Hub
              </CardTitle>
            </div>
          </div>
          <CardDescription className="text-sm">
            Sign in to your internal engineering workspace.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {!databaseConfigured && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">PostgreSQL not configured</p>
                <p className="mt-0.5 text-muted-foreground">
                  Set <code className="font-mono">DATABASE_URL</code> in <code className="font-mono">.env</code> and run{" "}
                  <code className="font-mono">npm run db:push</code> &amp; <code className="font-mono">npm run db:seed</code>.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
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
                  placeholder="admin@engops.local"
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
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-9 pl-9 text-sm"
                  required
                  autoComplete="current-password"
                />
              </div>
            </div>

            <Button
              type="submit"
              className="h-9 w-full font-medium"
              disabled={isLoading || !databaseConfigured}
            >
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

          {hasAnyOAuth && (
            <>
              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <Separator />
                </div>
                <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                  <span className="bg-card px-2.5 text-muted-foreground">Or continue with</span>
                </div>
              </div>

              <div className="grid gap-2">
                {oauthProviders.microsoftEntraId && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9"
                    onClick={() => handleOAuthSignIn("microsoft-entra-id")}
                    disabled={oauthLoading !== null}
                  >
                    {oauthLoading === "microsoft-entra-id" && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Microsoft Entra ID
                  </Button>
                )}
                {oauthProviders.github && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9"
                    onClick={() => handleOAuthSignIn("github")}
                    disabled={oauthLoading !== null}
                  >
                    {oauthLoading === "github" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    GitHub
                  </Button>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Seeded Accounts Quick-Fill Panel */}
      <Card className="border-border/90 bg-card shadow-2xs">
        <CardContent className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Seeded Internal Accounts</span>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">EngOps@2026</span>
          </div>

          <div className="divide-y divide-border/70 rounded-lg border border-border bg-background/60">
            {SEEDED_ACCOUNTS.map((acc) => (
              <div
                key={acc.email}
                className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-foreground">{acc.role}</span>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">
                    {acc.email}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 shrink-0 px-3 text-[11px] font-medium"
                  disabled={isLoading || !databaseConfigured}
                  onClick={() => handleFillAccount(acc.email, acc.password)}
                >
                  Fill
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
