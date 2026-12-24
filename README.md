# Engineering Operations Hub (Frontend)

Next.js App Router frontend for the internal **Engineering Operations Platform**.

## Stack
- Next.js (App Router), React, TypeScript
- Tailwind CSS & shadcn/ui
- Auth.js (Credentials + optional Microsoft Entra ID / GitHub SSO backed by `SD-dashboard-BE`)

## Local Development
1. Copy `.env.example` to `.env` and set `BACKEND_URL`, `AUTH_SECRET`, and `AUTH_URL`.
2. Ensure the NestJS backend (`SD-dashboard-BE`) is running.
3. Start the frontend:
   ```bash
   npm run dev
   ```

## Scripts
- `npm run dev` — Start development server
- `npm run build` — Build for production
- `npm run start` — Start production server
- `npm run lint` — Run ESLint
