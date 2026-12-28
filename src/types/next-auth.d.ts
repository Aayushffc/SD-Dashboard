import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    accessToken: string;
    user: {
      id: string;
      permissions: string[];
      designation?: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    permissions?: string[];
    designation?: string | null;
    accessToken?: string;
  }
}