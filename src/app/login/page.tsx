import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getEnabledOAuthProviders } from "@/auth.config";
import { isDatabaseConfigured } from "@/lib/prisma";
import { LoginForm } from "@/components/auth/login-form";

async function LoginContent() {
  await connection();
  const session = await auth();
  if (session?.user) {
    redirect("/dashboard");
  }

  return (
    <LoginForm
      oauthProviders={getEnabledOAuthProviders()}
      databaseConfigured={isDatabaseConfigured()}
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
