# Production Readiness

## Required Vercel environment variables

Configure these values in **Vercel → Project Settings → Environment Variables** for Production, Preview, and Development as appropriate:

- `GEMINI_API_KEY`
- `FIREBASE_SERVICE_ACCOUNT` (the complete service-account JSON as a single secret value)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Never commit a service account, API key, `.env`, or Firebase JSON file.

## Deployment gate

Every push and pull request to `main` runs:

1. TypeScript compilation and production build.
2. Serverless API bundle generation.
3. A local health check.
4. The 22-case command suite.
5. The 11-case business/Firestore audit suite.

Vercel additionally serves `X-Content-Type-Options`, clickjacking protection, a strict referrer policy, and a restrictive permissions policy.

## Persistence boundary

Vercel's function filesystem is ephemeral. The bundled file-backed store is suitable for local/demo execution only; the durable production source of truth must be Cloud Firestore, accessed using the authenticated store-scoped Firebase session. Do not rely on `/tmp` state for financial records.

## Pre-release checklist

- All GitHub Actions checks are green.
- The Vercel deployment reports **Ready**.
- `/api` returns `{ "ok": true }`.
- Firebase rules are deployed and verified against a second store ID.
- A sale, payment, restock, and cancellation have been checked in a production-like Firebase project.
