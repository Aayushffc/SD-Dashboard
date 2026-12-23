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
    />
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="absolute right-5 top-5">
        <ThemeToggle />
      </div>
      <Suspense fallback={<div className="h-[460px] w-full max-w-[420px] animate-pulse rounded-2xl border border-border bg-card" />}>
        <LoginContent />
      </Suspense>
    </main>
  );
}
