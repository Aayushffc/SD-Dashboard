# Vercel Deployment Guide (SD-Dashboard)

This repository is configured for **Vercel** via [`vercel.json`](./vercel.json) and Auth.js `trustHost: true` in [`src/auth.config.ts`](./src/auth.config.ts).

## Setup Steps on Vercel

1. Push `SD-Dashboard` to GitHub/GitLab.
2. In Vercel, click **Add New → Project** and import `SD-Dashboard`.
3. Keep the detected **Next.js** framework settings (`buildCommand: npm run build`).
4. Add the Environment Variables below under **Project Settings → Environment Variables**.
5. Deploy, then copy your assigned Vercel URL (e.g. `https://sd-dashboard.vercel.app`) back into your Render backend's `FRONTEND_URL` and `CORS_ORIGIN` variables.

## Required Environment Variables (Vercel)

| Variable | Example / Notes |
| --- | --- |
| `BACKEND_URL` | Your Render backend URL, e.g. `https://sd-dashboard-be.onrender.com` (no trailing slash) |
| `INTERNAL_API_SECRET` | Must match `INTERNAL_API_SECRET` set on Render (`SD-dashboard-BE`) |
| `AUTH_SECRET` | Secure random secret (`openssl rand -base64 32`) |
| `AUTH_TRUST_HOST` | `true` |
| `AUTH_URL` | Optional on Vercel; set to your production URL (e.g. `https://sd-dashboard.vercel.app`) if using a custom domain |

## Optional Auth.js Login Providers

If you enable GitHub or Microsoft Entra ID login on the `/login` page:
- `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`
- `AUTH_MICROSOFT_ENTRA_ID_ID`, `AUTH_MICROSOFT_ENTRA_ID_SECRET`, `AUTH_MICROSOFT_ENTRA_ID_ISSUER`
