import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { authConfig } from "@/auth.config";
import { apiPost } from "@/lib/api-client";
import type { UserRole } from "@/lib/domain-types";
import { deriveRoleFromPermissions } from "@/lib/rbac";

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
    role?: UserRole;
    permissions: string[];
    roles?: string[];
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

          const permissions = data.user.permissions ?? [];
          return {
            id: data.user.id,
            name: data.user.name,
            email: data.user.email,
            role: data.user.role ?? deriveRoleFromPermissions(permissions),
            permissions,
            roles: data.user.roles ?? [],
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
    async jwt({ token, user, account, profile }) {
      if (account && account.provider !== "credentials") {
        const entraProfile = profile as
          | { email?: string; preferred_username?: string; name?: string }
          | undefined;
        const oauthEmail =
          user?.email ||
          entraProfile?.email ||
          entraProfile?.preferred_username ||
          token.email;
        const oauthName = user?.name || entraProfile?.name || undefined;

        if (oauthEmail) {
          try {
            const internalSecret = (process.env.INTERNAL_API_SECRET ?? "")
              .trim()
              .replace(/^["']|["']$/g, "");
            const synced = await apiPost<BackendAuthResponse>(
              "/auth/oauth-sync",
              {
                email: oauthEmail,
                name: oauthName,
                provider: account.provider,
                providerAccountId: account.providerAccountId,
              },
              null,
              {
                "x-internal-secret": internalSecret,
              },
            );
            token.id = synced.user.id;
            token.email = synced.user.email;
            token.name = synced.user.name;
            token.permissions = synced.user.permissions ?? [];
            token.roles = synced.user.roles ?? [];
            token.role =
              synced.user.role ??
              deriveRoleFromPermissions(synced.user.permissions ?? []);
            token.designation = synced.user.designation;
            token.accessToken = synced.accessToken;
            delete token.picture;
            return token;
          } catch (err) {
            console.error(
              "[auth] Failed to sync OAuth user with backend:",
              err,
            );
            return token;
          }
        }
      }

      if (user) {
        const permissions = user.permissions ?? [];
        token.id = user.id;
        token.permissions = permissions;
        token.roles = user.roles ?? [];
        token.role = (user.role ??
          deriveRoleFromPermissions(permissions)) as UserRole;
        token.designation = user.designation ?? null;
        token.accessToken = user.accessToken ?? "";
      }
      return token;
    },
  },
});
