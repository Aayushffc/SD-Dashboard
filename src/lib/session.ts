import { cache } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { UserRole } from "@/lib/domain-types";
import { hasPermission, type Permission } from "@/lib/rbac";

export interface AuthContext {
  userId: string;
  name: string;
  email: string;
  role?: UserRole;
  permissions: string[];
  roles: string[];
  designation?: string | null;
  accessToken: string;
}

export const getAuthSession = cache(async (): Promise<AuthContext | null> => {
  await connection();
  const session = await auth();
  if (!session?.user?.id || !session.accessToken) {
    return null;
  }
  return {
    userId: session.user.id,
    name: session.user.name ?? "Team Member",
    email: session.user.email ?? "",
    role: session.user.role,
    permissions: session.user.permissions ?? [],
    roles: session.user.roles ?? [],
    designation: session.user.designation,
    accessToken: session.accessToken,
  };
});

export async function requireAuthSession(): Promise<AuthContext> {
  const ctx = await getAuthSession();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

export async function requirePermission(permission: Permission): Promise<AuthContext> {
  const ctx = await requireAuthSession();
  if (!hasPermission(ctx, permission)) {
    throw new Error("You do not have permission to perform this action.");
  }
  return ctx;
}