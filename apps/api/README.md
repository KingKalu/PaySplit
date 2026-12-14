# PaySplit API

The API is an Express service. Routes are mounted below `/api/v1`; request and
response bodies use JSON unless an endpoint returns a downloadable document.

## Run and test

From the repository root:

```sh
pnpm --filter api dev
pnpm --filter api build
pnpm --filter api test
```

`pnpm --filter api test` runs the API's TypeScript tests with Node's test
runner through `tsx`.

## Authentication and authorization

Customer and administrator sessions are issued by Better Auth. Sign-in sets an
HTTP session cookie; send that cookie on subsequent requests. The configured
frontend origins are allowed with credentialed CORS. Do not send provider
secrets or identity documents in query strings.

Most customer endpoints require an authenticated session. Administrative
endpoints additionally require the authenticated user's persisted role to be
`ADMIN`. Financial operations also check email/KYC eligibility server-side.

| Method | Path                           | Access               | Purpose                                                     |
| ------ | ------------------------------ | -------------------- | ----------------------------------------------------------- |
| POST   | `/auth/sign-up`                | Public               | Create an account with `name`, `email`, and `password`      |
| POST   | `/auth/sign-in`                | Public               | Sign in with `email`, `password`, and optional `rememberMe` |
| POST   | `/auth/sign-out`               | Session              | End the current session                                     |
| GET    | `/auth/me`                     | Session              | Return the current user                                     |
| POST   | `/auth/verify-email`           | Public               | Verify `{ "email": "...", "otp": "123456" }`                |
| POST   | `/auth/resend-verification`    | Public, rate-limited | Resend an email code                                        |
| POST   | `/auth/password-reset/request` | Public, rate-limited | Request a password reset link                               |
| POST   | `/auth/password-reset/reset`   | Public               | Reset with `{ "token": "...", "newPassword": "..." }`       |
| POST   | `/auth/change-password`        | Session              | Change password using `currentPassword` and `newPassword`   |

Passwords must be 12–128 characters and contain lowercase, uppercase, numeric,
and special characters.

## Customer endpoints

| Method             | Path                                                       | Access                      | Purpose                                             |
| ------------------ | ---------------------------------------------------------- | --------------------------- | --------------------------------------------------- |
| GET                | `/health`                                                  | Public                      | Health check                                        |
| GET, PATCH         | `/users/me`                                                | Session                     | Read or update the current profile                  |
| GET                | `/kyc/status`                                              | Session                     | Read identity verification status                   |
| POST               | `/kyc`                                                     | Session                     | Submit KYC information                              |
| POST               | `/kyc/salary-account-identity`                             | Session                     | Submit additional salary-account identity           |
| GET                | `/salary-accounts`                                         | Session                     | List salary accounts with ledger balances           |
| GET                | `/salary-accounts/payments`                                | Session                     | Paginated confirmed salary payments                 |
| POST               | `/salary-accounts`                                         | Session, eligible user      | Provision a salary account                          |
| GET, POST          | `/wallets`                                                 | Session                     | List or create Wallets                              |
| GET, PATCH, DELETE | `/wallets/:id`                                             | Session, owner              | Read, update, or remove a Wallet                    |
| POST               | `/wallets/:id/move-to-salary`                              | Session, eligible user      | Reallocate Wallet funds internally                  |
| GET, POST          | `/beneficiaries`                                           | Session                     | List or create Beneficiaries                        |
| GET, PATCH, DELETE | `/beneficiaries/:id`                                       | Session, owner              | Read, update, or remove a Beneficiary               |
| GET                | `/beneficiaries/banks`                                     | Session                     | List provider-supported banks                       |
| POST               | `/beneficiaries/account-name`                              | Session                     | Resolve bank account details                        |
| GET, POST          | `/split-rules`                                             | Session                     | List or create split rules                          |
| GET, PATCH, DELETE | `/split-rules/:id`                                         | Session, owner              | Read, update, or delete a split rule                |
| GET                | `/split-rules/destination/:destinationType/:destinationId` | Session                     | Find the rule linked to a destination               |
| POST               | `/split-rules/:id/activate`                                | Session, eligible user      | Activate a rule                                     |
| POST               | `/split-rules/:id/pause`                                   | Session                     | Pause a rule                                        |
| POST               | `/split-rules/:id/resume`                                  | Session, eligible user      | Resume a rule                                       |
| GET                | `/split-executions`                                        | Session                     | Paginated execution history                         |
| GET                | `/split-executions/:id`                                    | Session, owner              | Read an execution and allocations                   |
| POST               | `/split-executions/run-now`                                | Session, eligible user      | Queue manual execution                              |
| GET                | `/transactions`                                            | Session                     | Search/filter transaction history                   |
| GET                | `/transactions/:id`                                        | Session, owner              | Read transaction details                            |
| GET                | `/transactions/:id/receipt/pdf`                            | Session, posted transaction | Download a transaction receipt                      |
| GET                | `/transactions/statement/csv`                              | Session                     | Download a CSV statement                            |
| GET                | `/transactions/statement/pdf`                              | Session                     | Download a PDF statement                            |
| GET                | `/dashboard`                                               | Session                     | Aggregate dashboard information                     |
| GET                | `/dashboard/salary-account`                                | Session                     | Salary account summary                              |
| GET                | `/dashboard/salary`                                        | Session                     | Salary received for a period                        |
| GET                | `/dashboard/allocation`                                    | Session                     | Successfully completed allocations for a period     |
| GET                | `/dashboard/wallets`                                       | Session                     | Wallet balances                                     |
| GET                | `/dashboard/remaining-salary`                              | Session                     | Salary balance less pending allocation reservations |
| GET                | `/dashboard/recent-transactions`                           | Session                     | Recent financial activity                           |
| GET, PATCH         | `/notifications/preferences`                               | Session                     | Read or update optional email preferences           |

Wallet and Beneficiary creation/update endpoints use strict JSON schemas;
unknown fields are rejected. Monetary amounts are decimal strings with at most
two fraction digits unless the split-rule schema accepts a percentage value
with up to two fraction digits. Categories and allocation methods are enums.

Dashboard and transaction period filters use ISO dates (`YYYY-MM-DD`).
Transaction history supports type, status, destination, Wallet, date range,
search, and pagination filters. Split execution and Wallet movement requests
use UUID idempotency keys; clients should retain and reuse the same key when
retrying the same operation.

## Administrator endpoints

Administrator routes require a valid session whose role is `ADMIN`.
Administrative requests are recorded in the audit log.

| Method     | Path                                                 | Purpose                                               |
| ---------- | ---------------------------------------------------- | ----------------------------------------------------- |
| POST       | `/admin/auth/sign-in`                                | Sign in to the administrator console                  |
| POST       | `/admin/auth/password-reset/request`                 | Request administrator password reset                  |
| POST       | `/admin/auth/password-reset/reset`                   | Complete administrator password reset                 |
| POST       | `/admin/change-password`                             | Change the signed-in administrator's password         |
| GET, PATCH | `/admin/profile`                                     | Read or update the administrator's own profile        |
| GET        | `/admin/overview`                                    | Platform and confirmed live salary statistics         |
| GET        | `/admin/users`                                       | Search/filter and paginate customer accounts          |
| GET        | `/admin/users/:userId`                               | Read a customer's profile and financial configuration |
| GET        | `/admin/salary-payments`                             | Search and paginate confirmed salary payments         |
| GET        | `/admin/users/:userId/split-executions/:executionId` | Read execution allocation breakdown                   |

The user list accepts `search`, `verification` (`all`, `verified`, or
`unverified`), `page`, and `limit`. Salary-payment listing accepts `userId`,
`search`, `startDate`, `endDate`, `page`, and `limit`.

Provider-backed admin salary pay-in and its history are not currently exposed:
the configured payment provider has no supported test-credit operation for an
existing virtual salary account. These must not be simulated by directly
crediting the customer ledger.

## Provider webhook

| Method | Path               | Access                 | Purpose                                                          |
| ------ | ------------------ | ---------------------- | ---------------------------------------------------------------- |
| POST   | `/webhooks/hepaid` | Valid HePaid signature | Confirm a virtual-account salary credit and initialize its split |

The webhook must be sent as raw JSON and include the provider signature, event
ID, and event type headers. Invalid signatures, inconsistent headers, pending
credits, and production test-mode credits are rejected. Duplicate confirmed
events are acknowledged idempotently.

## Errors and status codes

Validation errors return `400` with an `error` object containing field issues.
Unauthenticated requests return `401`; authenticated users without the required
role or financial eligibility receive `403`. Missing resources return `404`;
conflicts such as duplicate or unsafe financial operations return `409`.
Unexpected server/provider failures return a generic `500` or provider-specific
`502` response without exposing secrets or raw sensitive provider details.
