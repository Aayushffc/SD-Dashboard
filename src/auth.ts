import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { authConfig } from "@/auth.config";
import { apiPost } from "@/lib/api-client";
import type { UserRole } from "@/lib/domain-types";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

interface BackendAuthResponse {
  accessToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    designation: string | null;
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    ...authConfig.providers,
    Credentials({
      name: "Internal Account",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        try {
          const data = await apiPost<BackendAuthResponse>("/auth/login", {
            email: parsed.data.email,
            password: parsed.data.password,
          });

          return {
            id: data.user.id,
            name: data.user.name,
            email: data.user.email,
            role: data.user.role,
            designation: data.user.designation,
            accessToken: data.accessToken,
          };
        } catch {
          return null;
        }
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, account }) {
      if (account && account.provider !== "credentials" && user?.email) {
        try {
          const synced = await apiPost<BackendAuthResponse>(
            "/auth/oauth-sync",
            {
              email: user.email,
              name: user.name ?? undefined,
              image: user.image ?? null,
              provider: account.provider,
              providerAccountId: account.providerAccountId,
            },
            null,
            {
              "x-internal-secret": process.env.INTERNAL_API_SECRET ?? "",
            }
          );
          token.id = synced.user.id;
          token.role = synced.user.role;
          token.designation = synced.user.designation;
          token.accessToken = synced.accessToken;
          return token;
        } catch {
          return token;
        }
      }

      if (user) {
        token.id = user.id;
        token.role = (user.role ?? "TEAM_MEMBER") as UserRole;
        token.designation = user.designation ?? null;
        token.accessToken = user.accessToken ?? "";
      }
      return token;
    },
  },
});
