import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { hasPermission, type Permission } from "@/lib/rbac";
import type { UserRole } from "@/generated/prisma/enums";

export interface AuthContext {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  designation?: string | null;
}

export async function getAuthSession(): Promise<AuthContext | null> {
  await connection();
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  return {
    userId: session.user.id,
    name: session.user.name ?? "Team Member",
    email: session.user.email ?? "",
    role: session.user.role,
    designation: session.user.designation,
  };
}

export async function requireAuthSession(): Promise<AuthContext> {
  const ctx = await getAuthSession();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

export async function requirePermission(permission: Permission): Promise<AuthContext> {
  const ctx = await requireAuthSession();
  if (!hasPermission(ctx.role, permission)) {
    throw new Error("You do not have permission to perform this action.");
  }
  return ctx;
}
