import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getEnabledOAuthProviders } from "@/auth.config";
import { getBackendBaseUrl } from "@/lib/api-client";
import { LoginForm } from "@/components/auth/login-form";

async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${getBackendBaseUrl()}/api/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function LoginContent() {
  await connection();
  const session = await auth();
  if (session?.user && session?.accessToken) {
    redirect("/dashboard");
  }

  const backendReachable = await checkBackendHealth();

  return (
    <LoginForm
      oauthProviders={getEnabledOAuthProviders()}
      backendReachable={backendReachable}
      backendUrl={getBackendBaseUrl()}
    />
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Suspense fallback={<div className="h-[480px] w-full max-w-md animate-pulse rounded-xl border border-border bg-card" />}>
        <LoginContent />
      </Suspense>
    </main>
  );
}
