# PaySplit

PaySplit helps salaried users organise their money automatically. After a salary payment is confirmed in a dedicated collection account, active split rules allocate funds to purpose-based Wallets and external Beneficiaries. Any unallocated remainder stays in the salary account.

PaySplit is a software product, not a bank. Payment, identity-verification, email and database services must be configured for each deployment.

## Project links and delivery status

| Deliverable              | Status                                                                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public source repository | [github.com/KingKalu/PaySplit](https://github.com/KingKalu/PaySplit)                                                                                                                                                                  |
| Web deployment           | [pay-split-sigma.vercel.app](https://pay-split-sigma.vercel.app) — this is the Vercel URL listed in the repository About section. Its availability and connection to a live API could not be verified from the development workspace. |
| API deployment           | No API hosting configuration or live API URL is documented in this repository.                                                                                                                                                        |
| Product demo video       | [Watch the short demo on Loom](https://www.loom.com/share/b00e4fd4a2924515a93415446e831cd9).                                                                                                                                          |

## What the product does

- Guides users through account setup and identity verification.
- Provides a dedicated salary collection account through a configured provider.
- Lets users create Wallets, save Beneficiaries and configure fixed-amount or percentage split rules.
- Executes eligible rules after a salary payment is confirmed; pending or failed transfers are not treated as successful allocations.
- Keeps unallocated salary in the salary account and provides transaction history, receipts and statements.
- Provides an administrator experience for reviewing customer accounts and financial activity.

## Architecture

This repository is a pnpm/Turborepo monorepo:

| Path                         | Responsibility                                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| `apps/web`                   | Customer and administrator web application, built with Next.js, React and TypeScript.          |
| `apps/api`                   | Express API, authentication, business logic, provider integrations and Prisma database access. |
| `packages/ui`                | Shared UI package.                                                                             |
| `packages/eslint-config`     | Shared ESLint configuration.                                                                   |
| `packages/typescript-config` | Shared TypeScript configuration.                                                               |

The API is mounted at `/api/v1`. PostgreSQL stores application and financial records; Prisma migrations are in `apps/api/prisma/migrations`. See [apps/api/README.md](./apps/api/README.md) for the API route and access-control reference.

## Run locally

### Prerequisites

- Node.js 24 or newer
- pnpm 11.25.0
- A PostgreSQL database

Install pnpm if it is not already available:

```sh
npm install --global pnpm@11.25.0
```

Clone the public repository and install workspace dependencies:

```sh
git clone https://github.com/KingKalu/PaySplit.git
cd PaySplit
pnpm install
```

Create local environment files:

```sh
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Edit `apps/api/.env` and set at least:

- `DATABASE_URL` to your PostgreSQL connection string.
- `DIRECT_URL` to a direct, non-pooled PostgreSQL connection for migrations. It can match `DATABASE_URL` if your database provider does not use a pooler.
- `BETTER_AUTH_SECRET` and `KYC_IDENTIFIER_HMAC_SECRET` to different random secrets of at least 32 characters.
- `PORT=3005`, `AUTH_URL=http://localhost:3005` and `FRONTEND_URL=http://localhost:3000` for the defaults used by the web app.

The example database URLs use Neon-style connection strings. A different PostgreSQL provider can be used by replacing them. Do not commit `.env` or `.env.local` files or put provider secrets in frontend variables.

`KYC_PROVIDER=mock` is intended for local development only. Provider credentials and email settings are needed to exercise real verification, payment and email flows. Use provider sandbox/test credentials during development; do not use production credentials against local code.

Apply the committed database migrations:

```sh
pnpm --filter api db:deploy
```

Start the API and web app in separate terminals:

```sh
pnpm --filter api dev
```

```sh
pnpm --filter web dev
```

Open [http://localhost:3000](http://localhost:3000). The API listens at [http://localhost:3005](http://localhost:3005), and its health endpoint is [http://localhost:3005/api/v1/health](http://localhost:3005/api/v1/health).

For development, create a customer account through the app. Administrator access requires an account with the `ADMIN` role; the repository does not provide default admin credentials or a seed admin account.

To create and apply a new migration during development, use:

```sh
pnpm --filter api db:migrate
```

## Checks

Run API tests, build the API, and check/lint the web app:

```sh
pnpm --filter api test
pnpm --filter api build
pnpm --filter web check-types
pnpm --filter web lint
```

The root scripts also expose `pnpm build`, `pnpm lint` and `pnpm check-types` through Turborepo.

## Tool and platform choices

| Tool or platform                                                | Why it is used                                                                                                                                                 |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                                                      | Provides typed contracts and compile-time checks across the web app and API.                                                                                   |
| SQL and CSS                                                     | SQL migrations define database changes; CSS Modules provide responsive, component-scoped styling.                                                              |
| Next.js and React                                               | Build the customer and administrator interfaces with routing and interactive client components.                                                                |
| Express and Zod                                                 | Keep the API modular and validate request data at its boundaries.                                                                                              |
| PostgreSQL and Prisma                                           | Store relational account and transaction data, with schema migrations and typed queries.                                                                       |
| Better Auth                                                     | Provide session-based authentication; admin routes also enforce administrator roles.                                                                           |
| TanStack Query                                                  | Manage server state, caching and refetching in the web app.                                                                                                    |
| CSS Modules and Lucide                                          | Keep component styles scoped and provide consistent interface icons.                                                                                           |
| pnpm workspaces and Turborepo                                   | Manage shared packages and run repository tasks across the monorepo.                                                                                           |
| `@react-pdf/renderer` and PapaParse                             | Generate PDF receipts/statements and CSV statements in the API.                                                                                                |
| Node test runner with `tsx`, TypeScript and ESLint              | Run API tests without a separate test framework, and check types and code quality.                                                                             |
| GitHub                                                          | Host the public source repository and its history.                                                                                                             |
| Vercel                                                          | Host the web URL currently linked from the repository. API hosting must be configured separately.                                                              |
| Neon-compatible PostgreSQL connection strings                   | Provide the example hosted database configuration; any compatible PostgreSQL service can be substituted.                                                       |
| VS Code with Copilot SDK assistance                             | Used for implementation and code-navigation support.                                                                                                           |
| Linux development workspace and browser-based Playwright checks | Run local builds/tests and verify interactive layouts. The repository has no Docker or Compose setup; services run as Node processes during local development. |

The sample API configuration uses mock KYC by default and includes development/sandbox provider endpoints. The production deployment must use approved provider accounts, secure secrets, an appropriately configured database, and a separately hosted API.
