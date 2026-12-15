# PaySplit: Project Defense and Implementation Guide

This guide explains the PaySplit implementation in the repository as it exists, not just as the product requirements describe it. It is intended to help you explain the architecture, trace important flows, discuss trade-offs honestly, and answer technical review questions.

## How to read the evidence

- **Implemented** means the behavior or structure is visible in source code or the Prisma schema.
- **Specified** means it appears in the [PRD](../PRD.md), but source code still has to be checked before claiming it works.
- **Inferred rationale** means a reasonable engineering explanation for a choice. The repository does not contain architecture decision records that prove the team’s historical motivation.

The local `apps/api/.env` file was not inspected because it may contain credentials. The provider configuration discussed below is based on source defaults and the checked-in example configuration, not the current local secrets or a live provider account.

## 1. The project in one minute

PaySplit helps a salaried user direct a confirmed salary payment according to rules they configure. A user has a salary collection account, internal Wallets, and external Beneficiaries. When a salary credit is confirmed, PaySplit creates a ledger record, plans active split rules in priority order, posts internal Wallet allocations, and submits external Beneficiary transfers through HePaid. The user can see the results, remaining funds, and transaction history.

The product is not a bank. HePaid is the external financial provider in this implementation. PaySplit’s own database and ledger track salary receipts, internal Wallet movements, split executions, and provider transfer outcomes.

### Whiteboard architecture

```text
                         ┌─────────────────────────────┐
                         │ User's browser              │
                         │ Next.js / React feature UI  │
                         │ TanStack Query + Axios      │
                         └──────────────┬──────────────┘
                                        │ HTTPS / JSON / cookies
                                        ▼
┌────────────────────────────────────────────────────────────────────┐
│ Express API: one Node process, routes mounted under /api/v1        │
│ security middleware -> route -> auth/role/eligibility -> Zod       │
│ -> controller -> application service -> domain policy              │
│ -> Prisma repository                                               │
└───────────────┬──────────────────────────┬─────────────────────────┘
                │                          │
                ▼                          ▼
       ┌─────────────────┐       ┌──────────────────────────┐
       │ PostgreSQL      │       │ External providers       │
       │ Prisma schema,  │       │ HePaid: virtual accounts │
       │ migrations,     │       │ and bank transfers       │
       │ ledger          │       │ Dojah: identity checks   │
       └─────────────────┘       │ Email: configured vendor │
                                 └─────────────┬────────────┘
                                               │ signed webhook
                                               ▼
                                  Salary webhook -> ledger
                                  -> split execution worker
```

This is a **modular monolith**, not a microservice architecture. The web and API are separate applications in one repository. The API feature modules run in one Express process and share one PostgreSQL database. The API also starts its split and monthly-notification timers in that process.

## 2. Repository and technology map

| Area                                                          | Responsibility in this repository                                                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [`apps/web`](../apps/web)                                     | Next.js App Router frontend, customer and administrator screens, feature queries and mutations.           |
| [`apps/api`](../apps/api)                                     | Express API, authentication, business logic, persistence adapters, provider integrations, jobs and tests. |
| [`packages/ui`](../packages/ui)                               | Shared React UI package.                                                                                  |
| [`packages/eslint-config`](../packages/eslint-config)         | Shared lint configuration.                                                                                |
| [`packages/typescript-config`](../packages/typescript-config) | Shared TypeScript configurations.                                                                         |
| Root `pnpm-workspace.yaml`, `turbo.json`, and `package.json`  | pnpm workspace and Turborepo task orchestration.                                                          |

The principal technologies and their actual roles are:

| Technology                                 | Actual role                                                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| TypeScript                                 | Application and shared-package language.                                                                  |
| Next.js and React                          | Web UI and route composition. Feature implementations live under `apps/web/src/modules`.                  |
| TanStack Query and Axios                   | Browser-side server-state queries/mutations and HTTP requests. The shared Axios client sends credentials. |
| Express                                    | REST API and middleware pipeline.                                                                         |
| Zod                                        | Request and provider-payload validation at runtime.                                                       |
| Better Auth                                | Authentication/session implementation, configured inside the API and backed by Prisma.                    |
| PostgreSQL and Prisma                      | Relational persistence, generated database client, schema and migrations.                                 |
| HePaid adapter                             | Virtual salary account provisioning, bank transfer, bank lookup and transfer-status lookup.               |
| Mock and Dojah identity adapters           | KYC provider interface. The source defaults to mock KYC and a Dojah sandbox URL.                          |
| Resend, Brevo, and ZeptoMail SMTP adapters | Configurable transactional email implementations.                                                         |
| `@react-pdf/renderer` and PapaParse        | PDF receipt/statement rendering and CSV statement generation.                                             |
| Node test runner with `tsx`                | API unit, repository, webhook and integration tests.                                                      |
| CSS Modules and Lucide                     | Component-scoped styles and icons in the frontend.                                                        |

These are implementation facts. The codebase does not document a historical reason for every library choice; a defensible, explicitly inferred rationale and its trade-offs appear in [Section 12](#12-architectural-choices-and-trade-offs).

## 3. Application entry points and request lifecycle

### Entry points

- Next.js route files under [`apps/web/app`](../apps/web/app) wrap page-level feature components. For example, [`dashboard/page.tsx`](../apps/web/app/dashboard/page.tsx) renders the `DashboardPage` component.
- [`apps/web/app/layout.tsx`](../apps/web/app/layout.tsx) establishes the root layout; [`providers.tsx`](../apps/web/app/providers.tsx) creates the TanStack Query client.
- The frontend API client is [`apps/web/src/lib/api/client.ts`](../apps/web/src/lib/api/client.ts). Its default API base is `http://localhost:3005/api/v1`, overridable by `NEXT_PUBLIC_API_URL`, and `withCredentials` is enabled.
- The API entry point is [`apps/api/src/index.ts`](../apps/api/src/index.ts). It creates the Express app, installs middleware, mounts feature routers, and starts the server and in-process workers.
- [`apps/api/src/core/prisma.ts`](../apps/api/src/core/prisma.ts) creates the Prisma client using `@prisma/adapter-pg` and the configured PostgreSQL connection string.

### Request lifecycle

```text
Page/component
  -> TanStack Query hook or mutation
  -> Axios apiClient
  -> Express route
  -> authenticate() -> currentUser -> role/financial-eligibility checks
  -> request validation where defined
  -> controller
  -> application service
  -> domain policy and repository interface
  -> Prisma repository / PostgreSQL transaction
  <- JSON response
  <- query result or invalidation updates the UI
```

The dashboard is a useful concrete example. [`DashboardPage`](../apps/web/src/modules/dashboard/components/dashboard-page.tsx) requests current user, profile, KYC, Wallets, Beneficiaries, split rules, salary accounts and transactions through feature hooks. The API also exposes a dashboard aggregation endpoint, but the inspected dashboard component composes these separate feature queries rather than using one aggregate query.

The API is organized by feature. A typical module separates:

- `api`: Express routes, controllers, request schemas and dependency wiring.
- `application`: use cases/services.
- `domain`: types, repository/provider interfaces and business policies.
- `infrastructure`: Prisma repositories and external-provider adapters.

This is a source structure, not an absolute rule: some modules have fewer layers. Dependencies are commonly wired in `api/dependencies.ts`, so application services depend on interfaces while runtime code supplies Prisma-backed repositories and provider adapters.

### Middleware, validation, and errors

The API bootstrap installs Helmet, CORS with credentials, Morgan request logging, and rate limiting. The HePaid webhook is mounted before ordinary JSON parsing so the handler can verify the exact raw body. It has a separate rate limit and a 1 MB raw-body limit.

[`validate-request.ts`](../apps/api/src/core/http/validate-request.ts) provides a shared Zod-based validator for body, params and query schemas. The centralized [`error-handler.ts`](../apps/api/src/core/http/error-handler.ts) maps Zod errors to HTTP 400, preserves explicit `HttpError` statuses, and returns a generic message for server errors while logging those errors. Do not claim every route uses the helper without checking that route; validation is applied at route/controller boundaries where defined.

## 4. Authentication, authorization, and KYC eligibility

### Authentication

Better Auth is instantiated inside the API, not called as a separate authentication microservice. [`BetterAuthProvider`](../apps/api/src/shared/infrastructure/better-auth.ts) uses the Better Auth Prisma adapter configured for PostgreSQL. The Prisma schema includes Better Auth session, account and verification records.

The public sign-in, sign-up, email-verification and password-reset routes are defined in the auth router. Protected routes use `authenticate(authProvider)`. That middleware forwards the incoming cookie and authorization header to Better Auth’s session API, validates the returned session/user shape, and attaches the user to the Express request. The `currentUser` middleware then makes the authenticated user available to controllers.

### Authorization

Admin routes apply authentication, `currentUser`, `authorizeRoles("ADMIN")`, and admin audit middleware before protected admin endpoints. Admin sign-in and password-reset routes are intentionally outside that protected middleware so an administrator can establish or recover a session.

Customer ownership is also enforced in application/repository queries: user-scoped reads and updates use the authenticated user ID. Authentication alone must not be described as authorization; the route role check and resource ownership check are separate protections.

### Financial eligibility

`requireFinancialEligibility` checks for an authenticated user, verified email and the latest KYC status being `VERIFIED`. It is applied to restricted financial routes such as salary-account provisioning, activating/resuming rules, Run Now and Wallet-to-salary movement. The repository/service also repeats eligibility checks inside important financial transactions, which reduces reliance on a UI-only restriction or a middleware-only check.

The KYC provider factory supports mock and Dojah implementations. In checked-in settings, `KYC_PROVIDER` defaults to `mock` and the Dojah base URL defaults to a sandbox URL. That is a development default, not evidence that production KYC credentials or a production Dojah flow are configured.

## 5. Database architecture and relationships

The authoritative schema is [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma); migration SQL is under [`apps/api/prisma/migrations`](../apps/api/prisma/migrations). Prisma migrations make schema changes repeatable and reviewable across environments; `db:deploy` applies committed migrations without creating new ones.

### Main relationships

```text
User
 ├── auth sessions/accounts, KYC records, salary accounts and salary payments
 ├── Wallets, Beneficiaries and SplitRules
 ├── LedgerAccounts, LedgerTransactions and SplitExecutions
 ├── notification preference + notifications
 └── admin audit records (when acting as an admin)

SalaryAccount 1 ── 1 LedgerAccount
SalaryAccount 1 ── many SalaryPayments
SalaryPayment 1 ── 1 salary-receipt LedgerTransaction
SalaryPayment 0..1 ── 1 automatic SplitExecution

Wallet 1 ── 1 LedgerAccount
Wallet 0..1 ── 1 SplitRule
Beneficiary 0..1 ── 1 SplitRule

LedgerTransaction 1 ── many LedgerEntries ── 1 LedgerAccount per entry
SplitExecution 1 ── many SplitAllocations (execution-time snapshots)
```

Important database constraints include unique provider event and transaction IDs, unique transaction references, one optional split rule per Wallet/Beneficiary, a unique automatic execution per salary payment, and per-user idempotency keys for executions and ledger transactions. The split-allocation record keeps a snapshot of rule/destination details so that later edits to a rule or destination do not rewrite the historical execution.

### Amount representation

Financial ledger amounts are `BigInt` minor units. This avoids binary floating-point rounding in posted money amounts. Rule values and some target values are Prisma `Decimal`; they are parsed and converted to minor units for execution. The code configures Wallet and salary-account ledgers as NGN. A defense answer should distinguish a display amount such as `₦1,000.00` from the stored minor-unit integer.

## 6. Ledger and money movement

### Double-entry ledger

The implementation does use double-entry accounting. [`validateLedgerEntries`](../apps/api/src/modules/ledger/domain/policy.ts#L19) requires at least two positive entries and equal debit and credit totals, and prevents one account from appearing twice in a transaction. The Prisma ledger repository validates account ownership/currency and creates the transaction and entries atomically.

Balances are calculated from entries belonging to `POSTED` ledger transactions, using each account’s normal balance side. A Wallet is not a separate bank account: it is an internal ledger account associated with a Wallet record. The salary collection account is the provider-facing virtual account plus its internal PaySplit ledger account.

Examples:

| Event                           | Debit                        | Credit                       |
| ------------------------------- | ---------------------------- | ---------------------------- |
| Confirmed salary credit         | Provider-clearing account    | User’s salary-account ledger |
| Internal Wallet allocation      | User’s salary-account ledger | User’s Wallet ledger         |
| Wallet return to salary         | User’s Wallet ledger         | User’s salary-account ledger |
| Successful Beneficiary transfer | User’s salary-account ledger | Provider-clearing account    |

Wallet return is an internal ledger reallocation. [`PrismaWalletRepository.moveToSalary`](../apps/api/src/modules/wallets/infrastructure/prisma_wallet_repository.ts#L207) checks ownership, eligibility, pending movements and available Wallet balance, then posts a `WALLET_RETURN` transaction in a serializable Prisma transaction. It does not call HePaid to make a separate bank payout.

### Split rules and allocation planning

The split policy is in [`apps/api/src/modules/split-executions/domain/policy.ts`](../apps/api/src/modules/split-executions/domain/policy.ts). It orders by priority, then creation time, then ID. Percentage allocations use the original allocation base for that execution, not a repeatedly shrinking percentage base. The code uses integer arithmetic for percentage calculation. Each requested amount is still compared with the funds remaining at that rule’s position; an underfunded rule is skipped rather than partially paid.

For an automatic split, the source amount is the confirmed salary payment’s `amountPaid`, while spendable funds are bounded by current ledger balance and pending reservations. For Run Now, the source amount is the currently available, unreserved salary balance. The difference matters: automatic allocation is tied to a confirmed salary payment; Run Now acts on available funds not already committed.

### Execution states and persistence

`SplitExecution` records automatic or manual trigger, source/available/remaining amounts, status and allocations. An automatic execution has a unique salary-payment link. A manual execution requires an idempotency key, unique per user. Allocation rows retain statuses such as pending, succeeded, failed, skipped or reversed, together with requested/actual amounts and reasons.

The API worker claims queued/pending execution work using a database lease. The repository uses serializable transactions and `SELECT ... FOR UPDATE` on ledger-account rows around balance-sensitive operations. Pending allocations reserve salary funds so a later execution does not spend them twice.

For a Wallet allocation, the worker posts the salary debit, Wallet credit, successful allocation status and execution summary in one database transaction. For an external Beneficiary, the worker submits a HePaid transfer with a stable provider reference/idempotency key. It stores the provider transfer ID when available, then checks transfer status on subsequent worker passes. Retryable network/HTTP failures remain pending rather than being immediately marked failed; permanent errors are recorded as failures. A successful provider transfer is followed by a database transaction that posts the ledger movement and updates the allocation. Reversed outcomes are also represented as a separate allocation state.

### The distributed-transaction limitation

A PostgreSQL transaction cannot atomically commit with HePaid’s external transfer system. The implementation therefore relies on stable idempotency references, persisted states, repeated provider status lookups, and a database transaction when recording the final ledger outcome. This is a practical integration pattern, but it is not magical “exactly once” delivery. A provider with broken idempotency semantics, a prolonged outage, or a status that cannot be reconciled still needs operational handling and reconciliation.

The schema has a fee ledger transaction relation and a `FEE` transaction type, and provider fees are stored on split allocations. In the inspected split-success path, the posted transfer ledger entries reflect the requested transfer amount; I did not find a separate `LedgerTransactionType.FEE` posting in the API source. Do not claim fee accounting is fully reconciled without confirming the operating model or implementing/verifying that posting path.

## 7. HePaid and other integrations

### HePaid

[`HePaidPaymentProvider`](../apps/api/src/shared/infrastructure/hepaid-payment-provider.ts#L140) implements the application’s payment-provider interface. It uses HTTP `fetch`, bearer authentication, Zod-validated response envelopes, an `Idempotency-Key` header for POST operations, and a 30-second request timeout. It supports:

- Virtual-account provisioning using the user’s verified BVN/NIN identity.
- Payment operations defined by the provider interface.
- Supported-bank listing and account-name resolution.
- Beneficiary bank transfer creation and transfer status lookup.

The provider’s configured default base URL is a HePaid development endpoint. Runtime values can be overridden through environment settings, but the actual local `.env` was not inspected. Therefore, the code proves an adapter exists; it does not prove a live production account is configured.

### Incoming salary webhook

The mounted webhook handler is [`createHePaidWebhookController`](../apps/api/src/modules/salary-accounts/api/webhook-controller.ts#L43). It:

1. Requires the raw JSON body and configured webhook secret.
2. Verifies a timestamped HMAC-SHA256 signature with a constant-time comparison and a five-minute tolerance.
3. Parses and validates the event, and checks the event ID/type headers against the body.
4. Accepts the supported `virtual_account.credited` event with a succeeded transaction. Production rejects Test-mode events.
5. Persists webhook details, salary payment, and a posted salary-receipt ledger transaction in a database transaction.
6. Uses unique provider event/transaction IDs to detect duplicate delivery.
7. Initializes the automatic split for the confirmed provider transaction.

The salary ledger posting debits the provider-clearing account and credits the salary-account ledger with `amountPaid`. A duplicate matching event is acknowledged as a duplicate rather than creating another salary payment.

The visible webhook is for incoming virtual-account credits. I found no separate mounted outgoing-transfer webhook; Beneficiary transfer state is looked up by the split worker.

### KYC and email

KYC provider wiring supports mock and Dojah implementations. KYC identifiers are fingerprinted for matching, with the HMAC secret configured separately from other secrets; the records also retain masked identifier data. Do not claim production KYC is ready merely because the Dojah adapter exists.

Email is behind an `IEmailProvider` interface with Resend, Brevo and ZeptoMail SMTP implementations. Better Auth uses the configured email provider for verification and password-reset mail. Notifications are persisted with type, channel, status, reference, subject/body, and delivery result. The current schema supports email notifications, not a completed push/SMS implementation.

## 8. Background processing and notifications

The API starts two in-process timers from `app.listen`:

- Split execution polling every five seconds.
- Monthly split summary sending every 24 hours; the service selects the previous calendar month and uses a unique notification reference.

Split execution has persisted leases, so separate API instances can contend more safely than a pure process-local lock. The service also has a process-local `processing` guard to avoid overlapping calls in a single instance. There is no durable queue, separate scheduler service, or transactional outbox in the repository.

Salary-received and transfer notifications are created and sent by the notification service. Notification preferences are per-user booleans for salary received, transfer and monthly summary email. The service records `PENDING`, `SENT` or `FAILED` delivery state. Because these flows are not backed by a durable queue, delivery retry behavior and crash recovery are more limited than a dedicated job system.

## 9. Receipts, statements, transactions, and dashboard

Transaction records are assembled from ledger and allocation data. The API document generator creates PDF receipts and PDF statements with `@react-pdf/renderer` and CSV statements with PapaParse. This is server-side generation, not a screenshot of the current UI.

The API exposes dashboard summary routes for salary account, salary received, successful allocation, Wallet balance, remaining salary, recent transactions and an aggregate response. The frontend dashboard currently fetches its data through separate feature queries. This separation is useful in an interview: distinguish **an endpoint that exists** from **a page that consumes it**.

The transaction API supports filtering/search/pagination for financial activity; generated documents should be described as derived from authoritative server-side records, not client-supplied values.

## 10. Testing, local setup, and deployment evidence

### Tests and checks

The API package uses Node’s test runner through `tsx` (`pnpm --filter api test`). Tests exist for domain policies, application services, repositories, validation, the HePaid adapter/signature, notification/email pieces, and a salary-to-destination integration flow. The web package has type-check, lint and build scripts; no web `*.test.*` or `*.spec.*` files were found in the repository when this guide was prepared.

Useful repository checks:

```sh
pnpm --filter api test
pnpm --filter api build
pnpm --filter web check-types
pnpm --filter web lint
```

### Local startup

Prerequisites documented by the project are Node.js 24+, pnpm 11.25.0 and PostgreSQL. From the repository root:

```sh
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# Configure a local PostgreSQL database, distinct development secrets,
# and any provider credentials required for the flows you want to test.
pnpm --filter api db:deploy
```

Then start the API and web app in separate terminals:

```sh
pnpm --filter api dev
pnpm --filter web dev
```

The API defaults to port 3005 and the web app to port 3000. No seeded admin credentials are provided. Admin access requires an account with the `ADMIN` role.

### Deployment

The repository README lists a Vercel web URL, but it was not verifiable from the development workspace. No API hosting configuration, Vercel project manifest, Dockerfile/Compose setup, or GitHub Actions deployment workflow was found in the repository. Treat the live web URL as an unverified project link and do not claim that a production API is connected.

The short product demo is available at [Loom](https://www.loom.com/share/b00e4fd4a2924515a93415446e831cd9).

## 11. What is implemented versus what the PRD asks for

The PRD is a product source of truth, not proof of implementation. Important examples:

| Area                                                  | Codebase evidence                                                                                                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Double-entry ledger                                   | Implemented and validated in ledger policies/repositories.                                                                                                               |
| Confirmed salary event and automatic execution        | Implemented through the signed incoming webhook, persisted salary payment and split execution.                                                                           |
| Manual Run Now                                        | Implemented with a user-supplied idempotency key and available-funds checks.                                                                                             |
| Internal Wallet-to-salary return                      | Implemented as a `WALLET_RETURN` ledger transaction, not a provider payout.                                                                                              |
| Admin dashboard, user details, salary-payment listing | Admin routes/controllers exist and are protected by ADMIN authorization and audit middleware.                                                                            |
| Admin-initiated salary pay-in in PRD                  | I found no corresponding POST/pay-in route in the mounted admin router or admin module search. Do not say this v1 requirement is implemented unless the code is changed. |
| Dashboard aggregation API                             | Routes exist; the main dashboard component currently loads separate feature queries.                                                                                     |
| Notification preferences                              | Email preferences and email status persistence exist; push/SMS are not implemented in the schema.                                                                        |
| Production deployment                                 | Not established by repository configuration; the URL and API connection were not verified.                                                                               |
| Demo                                                  | A Loom short demo link is supplied in the README.                                                                                                                        |

This kind of gap statement is a strength in a defense. It shows you can distinguish requirements, code and deployed behavior.

## 12. Architectural choices and trade-offs

The “why” column below is intentionally marked as inference unless documented in the repository. Avoid presenting a plausible explanation as a historical fact.

### 12.1 pnpm/Turborepo monorepo

- **Implemented:** `apps/web`, `apps/api`, shared packages, workspace dependency links and root Turborepo tasks.
- **Likely rationale (inferred):** Keep web/API/shared configuration together and run builds/checks consistently.
- **Alternatives:** Separate repositories; plain pnpm workspace scripts; another task orchestrator.
- **Advantages:** One change can update a shared contract and its callers together; one lockfile and consistent tooling.
- **Costs/risks:** Large repository and shared tooling can couple otherwise separate deployment lifecycles; tasks and dependency boundaries need maintenance.
- **At scale:** Keep workspace boundaries clear, cache CI builds, and split repositories only if team ownership/release cadence justifies the operational overhead.

### 12.2 Modular Express API

- **Implemented:** One Express process, feature modules and layered API/application/domain/infrastructure code.
- **Likely rationale (inferred):** Modular code with less deployment/operations complexity than microservices.
- **Alternatives:** NestJS, a single unlayered route file, or separate services for auth/payments/notifications.
- **Advantages:** Easy to trace local calls and share one database transaction; service and repository interfaces support unit tests.
- **Costs/risks:** Modules can become coupled; one process can become a scaling and failure boundary; large features can overwhelm informal layer conventions.
- **At scale:** Preserve module ownership, put slow or independently scaled workloads behind durable queues, and extract a service only when boundaries and operational needs are clear.

### 12.3 Next.js frontend with client-side server-state queries

- **Implemented:** Next App Router pages render client feature components; TanStack Query manages server data and Axios sends credentialed requests.
- **Likely rationale (inferred):** Interactive account/dashboard screens benefit from client-side mutations, caching and refetching.
- **Alternatives:** Server components/server actions for more data access; a separate SPA; a backend-for-frontend.
- **Advantages:** Feature-level query/mutation hooks and a familiar React UI model.
- **Costs/risks:** Separate queries can create waterfalls or repeated requests; browser must reach the API; CORS/cookie domains require correct deployment configuration. The dashboard’s separate queries make this trade-off visible.
- **At scale:** Measure the dashboard’s query pattern; use the existing aggregate API where appropriate, batch calls, or introduce a BFF if it simplifies browser/API security and latency.

### 12.4 PostgreSQL and Prisma

- **Implemented:** Relational entities, unique constraints, indexes, Prisma client and versioned SQL migrations.
- **Likely rationale (inferred):** Financial records and ownership relationships need transactions, referential integrity and queryable history.
- **Alternatives:** Handwritten SQL everywhere, a document database, or a managed ledger product.
- **Advantages:** Foreign keys/unique constraints enforce important invariants; Prisma gives typed queries and repeatable migrations.
- **Costs/risks:** ORM abstractions can obscure query costs; schema changes require careful migration rollout; serializable transactions can conflict under load.
- **At scale:** Profile queries, index real access patterns, use bounded transactions, retry serialization conflicts carefully, and monitor connection-pool/lock behavior.

### 12.5 Better Auth sessions backed by the application database

- **Implemented:** Better Auth is configured inside the API with a Prisma PostgreSQL adapter, session cookies, email verification, password reset and an ADMIN/CUSTOMER role.
- **Likely rationale (inferred):** Use a maintained authentication library and keep identity/session persistence close to application data.
- **Alternatives:** JWT-only auth, an external identity provider, or a self-built password/session system.
- **Advantages:** Session revocation and user identity lookup are straightforward; authentication integrates with current request handling.
- **Costs/risks:** Protected requests make a session lookup; auth service and API share a database and process; cookies/CORS/trusted origins must be configured correctly.
- **At scale:** Consider an external identity provider or session cache only after measuring load; maintain backend role/resource checks regardless of frontend guards.

### 12.6 Double-entry ledger with integer minor units

- **Implemented:** Ledger accounts, immutable-style ledger transactions and entries; balanced debit/credit validation; BigInt minor-unit amounts; balances derived from posted entries. The PRD explicitly requires a double-entry ledger.
- **Likely rationale (supported by the product requirements):** A traceable ledger makes salary, Wallet and transfer movements reconcilable and reduces dependence on mutable balance columns.
- **Alternatives:** Store only a mutable balance; use floating-point amounts; outsource the entire ledger.
- **Advantages:** Each movement has a balanced accounting representation; history can explain balance changes; integer amounts avoid floating-point currency rounding.
- **Costs/risks:** Balance aggregation can become expensive; all new movement types need correct entries; provider fees/reversals must be represented consistently. A separate fee posting was not found in the inspected transfer-success path.
- **At scale:** Add derived balance snapshots/materialized views only as caches, keep the ledger authoritative, and build reconciliation jobs that compare provider records with ledger records.

### 12.7 Provider adapter and webhook integration

- **Implemented:** Payment-provider interface, HePaid adapter, idempotency keys, response validation, signed webhook verification and persistent event IDs.
- **Likely rationale (inferred):** Hide provider-specific HTTP details from business services and reduce duplicate financial actions.
- **Alternatives:** Provider SDK called directly from controllers; periodic-only polling; webhooks without an event inbox.
- **Advantages:** Provider calls are testable behind an interface; repeated commands can use stable idempotency keys; webhook payloads are validated before business logic.
- **Costs/risks:** Local DB and external provider cannot commit atomically; provider idempotency guarantees and retention periods must be understood; webhook key rotation and reconciliation require operations.
- **At scale:** Use a durable webhook inbox/outbox, queue provider work, monitor retries, and schedule routine provider-to-ledger reconciliation.

### 12.8 In-process timers for split and summary work

- **Implemented:** `setInterval` starts split polling every five seconds and monthly-summary processing every 24 hours from the API bootstrap. Split claims persist a lease in PostgreSQL.
- **Likely rationale (inferred):** Simple way to run background work in the current small deployment without introducing a queue dependency.
- **Alternatives:** BullMQ/Redis, a managed queue, database-backed job scheduler, cron-triggered worker.
- **Advantages:** Minimal infrastructure and shared application code.
- **Costs/risks:** Timers are process-local and stop on restart; multiple API instances each start timers; scheduling/retry/visibility are less explicit. The split lease helps multi-instance claims but does not replace a general durable job system.
- **At scale:** Move jobs to a durable queue/scheduler, preserve idempotency, persist attempts and deadlines, and provide metrics/dead-letter handling.

### 12.9 Email notifications persisted in the database

- **Implemented:** Notification records and statuses; email provider interface; per-user preferences; notification references are unique.
- **Likely rationale (inferred):** Let the product switch email vendors and retain a record of attempts/outcomes.
- **Alternatives:** Send emails directly with no persistence; send all mail through a single vendor SDK; queue-first delivery.
- **Advantages:** Vendor boundary is testable and application can expose delivery status.
- **Costs/risks:** Sending is not backed by a dedicated queue/outbox; failures/crashes need reliable retry policy; current channels are email-only.
- **At scale:** Write an outbox event in the same DB transaction as the business event and deliver asynchronously with bounded retries.

## 13. Defense questions and grounded answers

Use the answers as reasoning prompts, not scripts. A strong answer identifies the concrete mechanism, explains its limit, and proposes a proportionate next step.

### “Explain PaySplit’s architecture.”

PaySplit is a pnpm/Turborepo monorepo with a Next.js/React web app and one Express API. The browser calls the API with credentialed HTTP requests. The API is a modular monolith with feature routes/controllers, application services, domain policies/interfaces and Prisma-backed repositories. PostgreSQL stores identity, configuration, salary, ledger, split, transaction and notification data. HePaid handles virtual accounts and external bank transfers; mock/Dojah and email providers are adapters. Split and monthly-email work currently run on timers inside the API process.

### “Walk me through a normal API request.”

The page calls a TanStack Query hook or mutation. Axios sends it to `/api/v1` with cookies. Express middleware runs, the route authenticates the Better Auth session and attaches the current user, and restricted actions additionally check role/KYC/eligibility. A controller maps HTTP input to an application service; the service applies business rules and calls a repository; Prisma performs the database operation or transaction. The API returns JSON, then TanStack Query updates or refetches the UI state.

### “How does authentication work?”

Better Auth runs in the API and uses Prisma/PostgreSQL for users and sessions. The browser sends the session cookie. Protected route middleware calls Better Auth’s session API, validates the returned user/session shape and attaches it to Express. Admin routes add a role check and audit logging. This is session-based auth, not a self-contained JWT-only authorization model.

### “How does Prisma interact with PostgreSQL, and why migrations?”

The API creates a Prisma client with the PostgreSQL adapter and configured database URL. `schema.prisma` describes the models/relations; generated client types provide typed queries. SQL migration files version schema changes, so local and deployed databases can move through known schema states. A migration is not just a local schema edit; it is a reviewed deployment change.

### “How does HePaid fit into the system?”

The HePaid adapter implements the payment-provider interface. The salary-account service requests virtual-account provisioning after verifying the user’s KYC identity. For incoming money, HePaid calls our signed credit webhook; the API verifies the signature and event, records a salary payment and ledger credit, then initializes an automatic split. For an external Beneficiary allocation, the split worker creates or queries a HePaid transfer and records the result. Wallet allocations do not go to HePaid; they are internal ledger transfers.

### “How do you prevent duplicate salary payments or split executions?”

The webhook event ID and provider transaction ID have database uniqueness constraints. Salary payments and ledger transactions are persisted transactionally. Automatic split executions are unique per salary payment, and manual executions have a per-user idempotency key. Provider transfer requests reuse a stable transfer reference as their idempotency key. These mechanisms make duplicate delivery safe when the provider honors its idempotency contract; they do not justify claiming global exactly-once processing.

### “What happens when the webhook arrives twice?”

The API verifies the duplicate signature and validates the event again. The repository detects the existing provider event or transaction ID, verifies that the duplicate matches the original values, and returns a duplicate result rather than creating another salary payment/ledger credit. The webhook handler still ensures an automatic execution for that provider transaction; the unique salary-payment link makes that operation idempotent too.

### “How do you handle insufficient funds?”

The repository reads posted ledger balance and subtracts amounts reserved by pending allocations. The domain allocation policy orders rules and evaluates them against remaining funds. A rule must be fully funded; if not, it is skipped with a reason rather than partially paid. The execution summary shows remaining, skipped, pending and failed amounts.

### “How do you handle a transfer timeout?”

Retryable network errors and HTTP 408/429/5xx are not immediately treated as definitive failure. The allocation remains pending. If a provider transfer ID is already stored, the next worker pass queries HePaid; otherwise it retries creation with the same stable idempotency reference. That depends on HePaid’s idempotency behavior, and uncertain outcomes still need reconciliation.

### “How do you handle concurrent requests?”

The split/manual and Wallet return flows use serializable Prisma transactions, idempotency constraints, pending-fund reservations, and row locks on ledger accounts. Split work is claimed with a persisted 60-second lease. These mechanisms reduce concurrent double-spend and duplicate processing. At higher load, serialization conflicts and lock contention need metrics, carefully bounded retry policy and possibly partitioned processing.

### “How is a Wallet balance calculated?”

A Wallet is associated with a ledger account. Balance is derived from its posted ledger entries using the account’s normal balance side; it is not simply a `balance` column incremented by frontend actions. A split allocation credits the Wallet ledger while debiting the salary ledger. A return does the reverse in a `WALLET_RETURN` transaction.

### “What are the main security controls?”

The API uses Helmet, configured CORS with credentials, rate limiting, session authentication, admin role authorization, user-scoped repository queries, backend KYC eligibility checks, Zod validation, secrets kept in server configuration, and signed/timestamped webhook verification. KYC identifiers are fingerprinted and masked in records. These controls do not replace production secret management, least-privilege database access, provider reconciliation or a security review.

### “What happens if the application has one million users?”

First measure before rewriting: database query latency, connection-pool saturation, ledger balance aggregation, dashboard request count, split queue depth and provider latency. Likely improvements are a durable job queue/outbox, indexed and paginated queries, read-optimized balance snapshots validated against the ledger, provider reconciliation tooling, independent worker scaling and operational metrics. Keep the ledger authoritative and preserve idempotency. Do not jump immediately to microservices without evidence that module or scaling boundaries require them.

### “What is not implemented or not proven?”

The repository does not prove a live production provider account or a connected production API deployment. The mounted admin router has no salary-pay-in action despite that requirement appearing in the PRD. The dashboard component uses separate feature queries although an aggregate endpoint exists. No web test files or committed Docker/Compose/deployment workflow were found. Notification channels in the schema are email-only. I also did not find a separate fee ledger posting in the inspected Beneficiary-transfer success path.

## 14. Whiteboard flows

### Flow A: Run Now

```text
User clicks Run Now
  -> dashboard mutation sends idempotencyKey
  -> POST /api/v1/split-executions/run-now
  -> authenticate session and attach current user
  -> financial eligibility checks email + verified KYC
  -> application service calls initializeManual(userId, key)
  -> serializable DB transaction:
       return existing execution for same key, if any
       load active salary account and active rules
       lock salary ledger account
       calculate posted balance - pending reservations
       build priority-ordered allocation snapshot
       persist execution and allocations
  -> API returns execution; worker claims queued allocations
  -> Wallet: post internal double-entry ledger movement
     Beneficiary: submit/query HePaid transfer, then post outcome
  -> UI renders pending/succeeded/failed/skipped summary
```

The key distinction is that creating a split execution and performing its allocations are separate stages. A successful API response may mean the execution was queued, not that every external transfer has settled.

### Flow B: Incoming salary and automatic split

```text
Employer pays virtual account
  -> HePaid sends virtual_account.credited event
  -> raw-body HMAC/signature and payload/header validation
  -> event/account/provider/currency checks
  -> DB transaction:
       deduplicate event and provider transaction
       create salary-receipt ledger transaction
       debit provider clearing / credit salary account
       create SalaryPayment linked to ledger transaction
  -> initialize automatic execution keyed to that SalaryPayment
  -> worker processes Wallet allocations and Beneficiary transfers
  -> execution summary and transaction history are updated
```

## 15. Useful definitions

- **Salary account:** Provider-provisioned virtual collection account plus its PaySplit ledger account.
- **Wallet:** Internal destination with a ledger account; not a separate bank account in this implementation.
- **Beneficiary:** External recipient whose bank details are sent to HePaid for an external transfer.
- **Split rule:** User instruction describing destination, fixed amount or percentage, priority and status.
- **Split execution:** One attempt to apply active rules to a salary payment or current available funds.
- **Split allocation:** One rule’s execution-time outcome within an execution.
- **Ledger transaction:** A balanced accounting event with one or more debit/credit entries.
- **Pending reservation:** Funds committed to an unresolved allocation and therefore unavailable to another split.
- **Idempotency key:** Stable request identity used to return/reconcile one logical operation instead of duplicating it.
- **Reconciliation:** Comparing provider-authoritative outcomes with local salary, transfer and ledger records.

## 16. Source-code index

| Topic                                | Source                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API bootstrap and worker timers      | [`apps/api/src/index.ts`](../apps/api/src/index.ts)                                                                                                                                                                                                                                                                                                                                                                                                     |
| API settings and defaults            | [`apps/api/src/core/settings.ts`](../apps/api/src/core/settings.ts)                                                                                                                                                                                                                                                                                                                                                                                     |
| Prisma client and PostgreSQL adapter | [`apps/api/src/core/prisma.ts`](../apps/api/src/core/prisma.ts)                                                                                                                                                                                                                                                                                                                                                                                         |
| Prisma schema                        | [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma)                                                                                                                                                                                                                                                                                                                                                                                     |
| Authentication/session middleware    | [`apps/api/src/core/http/authentication.ts`](../apps/api/src/core/http/authentication.ts)                                                                                                                                                                                                                                                                                                                                                               |
| Admin authorization and routes       | [`apps/api/src/core/http/authorization.ts`](../apps/api/src/core/http/authorization.ts), [`apps/api/src/modules/admin/api/routes.ts`](../apps/api/src/modules/admin/api/routes.ts)                                                                                                                                                                                                                                                                      |
| Zod request validation and errors    | [`apps/api/src/core/http/validate-request.ts`](../apps/api/src/core/http/validate-request.ts), [`apps/api/src/core/http/error-handler.ts`](../apps/api/src/core/http/error-handler.ts)                                                                                                                                                                                                                                                                  |
| HePaid adapter and webhook signature | [`apps/api/src/shared/infrastructure/hepaid-payment-provider.ts`](../apps/api/src/shared/infrastructure/hepaid-payment-provider.ts), [`apps/api/src/shared/infrastructure/hepaid-webhook-signature.ts`](../apps/api/src/shared/infrastructure/hepaid-webhook-signature.ts)                                                                                                                                                                              |
| Salary webhook and persistence       | [`apps/api/src/modules/salary-accounts/api/webhook-controller.ts`](../apps/api/src/modules/salary-accounts/api/webhook-controller.ts), [`apps/api/src/modules/salary-accounts/infrastructure/prisma_salary_account_repository.ts`](../apps/api/src/modules/salary-accounts/infrastructure/prisma_salary_account_repository.ts)                                                                                                                          |
| Ledger policy and repository         | [`apps/api/src/modules/ledger/domain/policy.ts`](../apps/api/src/modules/ledger/domain/policy.ts), [`apps/api/src/modules/ledger/infrastructure/prisma_ledger_repository.ts`](../apps/api/src/modules/ledger/infrastructure/prisma_ledger_repository.ts)                                                                                                                                                                                                |
| Split policy/service/repository      | [`apps/api/src/modules/split-executions/domain/policy.ts`](../apps/api/src/modules/split-executions/domain/policy.ts), [`apps/api/src/modules/split-executions/application/services.ts`](../apps/api/src/modules/split-executions/application/services.ts), [`apps/api/src/modules/split-executions/infrastructure/prisma_split_execution_repository.ts`](../apps/api/src/modules/split-executions/infrastructure/prisma_split_execution_repository.ts) |
| Wallet creation and return movement  | [`apps/api/src/modules/wallets/infrastructure/prisma_wallet_repository.ts`](../apps/api/src/modules/wallets/infrastructure/prisma_wallet_repository.ts)                                                                                                                                                                                                                                                                                                 |
| Notifications                        | [`apps/api/src/modules/notifications/application/services.ts`](../apps/api/src/modules/notifications/application/services.ts)                                                                                                                                                                                                                                                                                                                           |
| Web API client and dashboard         | [`apps/web/src/lib/api/client.ts`](../apps/web/src/lib/api/client.ts), [`apps/web/src/modules/dashboard/components/dashboard-page.tsx`](../apps/web/src/modules/dashboard/components/dashboard-page.tsx)                                                                                                                                                                                                                                                |
| Product requirements                 | [`PRD.md`](../PRD.md)                                                                                                                                                                                                                                                                                                                                                                                                                                   |
