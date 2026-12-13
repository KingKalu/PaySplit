# PaySplit web app

## Setup

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL` to the API
base URL. It defaults to `http://localhost:3005/api/v1`, matching the local API.

Run the app from the repository root with `pnpm --filter web dev`, or from this
directory with `pnpm dev`.

## Frontend architecture

- `src/lib/api/client.ts` provides the shared Axios client. It sends cookies for
  the API's session-based authentication.
- `src/modules/<feature>/api` contains feature-specific API calls.
- `src/modules/<feature>/queries` contains React Query hooks for server state.
- `src/modules/<feature>/store` contains feature-scoped Zustand stores for
  client-only state.
- `src/modules/auth` contains cookie-session auth API calls, user/session query,
  and mutations for sign-in, sign-up, sign-out, and email verification.
- `src/modules/kyc` contains the profile, identity-document, liveness, and KYC
  status flows. Dojah supports Nigerian BVN/NIN and international passport or
  driver’s-license verification. Dojah sandbox BVN/NIN examples are shown only
  when the API is configured with the Dojah sandbox URL
  ([test data](https://docs.dojah.io/api-reference/get-started/sandbox-test-data));
  they must never be used for real verification.
- `src/modules/dashboard` contains the post-KYC salary setup wizard. Salary
  details, Wallets, Beneficiaries, and split-rule drafts are stored through
  feature APIs and React Query. Salary-account status drives the onboarding
  checklist, pending provisioning is refreshed automatically, and failed setup
  can be retried from the KYC page without repeating identity verification.
  Split rules remain drafts and are not executed.
- `src/modules/wallets`, `src/modules/beneficiaries`, and
  `src/modules/split-rules` contain the setup flow's server-state API and query
  hooks.
- `src/modules/landing` contains the public landing page and auth dialog entry
  points.
- `src/config/assets.ts` is the central registry for replaceable public images;
  keep design assets in `public/assets/` and swap them by replacing the file or
  updating the registry path.
- `app/providers.tsx` creates the browser QueryClient and makes it available to
  the app.

Keep API data in React Query rather than copying it into Zustand. Use Zustand
for transient interface state, such as navigation state.
KYC identifiers, uploaded identity documents, and selfie data stay in component
memory only and are sent directly to the API; they are not persisted in Zustand
or browser storage. The API retains only a masked identifier and a keyed
fingerprint after successful verification.

The current-user query treats `401` as a signed-out session (`null`) and lets
other API errors surface. Auth mutations expose their pending and error state
through React Query; successful sign-out clears other cached server data.

The health feature demonstrates the API and query pattern:

```tsx
"use client";

import { useHealthQuery } from "../src/modules/health/queries/use-health-query";

export function ApiStatus() {
  const { data, isPending, error } = useHealthQuery();

  return (
    <p>
      {isPending ? "Checking API..." : error ? "API unavailable" : data.status}
    </p>
  );
}
```

Add `NEXT_PUBLIC_API_URL` only for the public API origin and path. Do not put
secrets in `NEXT_PUBLIC_` environment variables.
