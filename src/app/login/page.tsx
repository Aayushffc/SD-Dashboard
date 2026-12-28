import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getEnabledOAuthProviders } from "@/auth.config";
import { apiGet } from "@/lib/api-client";
import { LoginForm } from "@/components/auth/login-form";
import { ThemeToggle } from "@/components/layout/theme-toggle";

async function checkBackendHealth(): Promise<boolean> {
  try {
    await apiGet<{ status: string }>("/health", null, 2500);
    return true;
  } catch {
    return false;
  }
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: "Access denied. Your account may be inactive or unauthorized.",
  OAuthAccountNotLinked:
    "This email is already registered with another sign-in method.",
  OAuthSignin: "Unable to start Microsoft Azure sign-in. Verify Azure App configuration.",
  OAuthCallbackError: "Azure sign-in callback failed. Please try again.",
  Configuration: "Authentication provider configuration is incomplete.",
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const [session, params] = await Promise.all([auth(), searchParams]);
  if (session?.user && session?.accessToken) {
    redirect("/dashboard");
  }

  const backendReachable = await checkBackendHealth();
  const initialError = params.error
    ? AUTH_ERROR_MESSAGES[params.error] ?? "Sign-in failed. Please try again."
    : null;

  return (
    <LoginForm
      oauthProviders={getEnabledOAuthProviders()}
      backendReachable={backendReachable}
      initialError={initialError}
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="absolute right-5 top-5">
        <ThemeToggle />
      </div>
      <Suspense fallback={<div className="h-[460px] w-full max-w-[420px] animate-pulse rounded-2xl border border-border bg-card" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
