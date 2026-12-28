import type { DefaultSession } from "next-auth";
import type { UserRole } from "@/lib/domain-types";

declare module "next-auth" {
  interface Session {
    accessToken: string;
    user: {
      id: string;
      role?: UserRole;
      permissions: string[];
      roles: string[];
      designation?: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    role?: UserRole;
    permissions?: string[];
    roles?: string[];
    designation?: string | null;
    accessToken?: string;
  }
}