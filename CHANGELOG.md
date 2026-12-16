# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-16

### Added

- `getDomainAudit(domain, { checks, dkimSelectors })` checks a domain's SPF,
  DMARC, and DKIM records the way receiving mail servers read them and lists
  each finding with its fix, typed as `DomainAuditReport`.
- Bulk job controls: `getBulkJobSummary`, `pauseBulkJob`, `resumeBulkJob`,
  `cancelBulkJob`, and `rerunBulkJobUnknowns`.
- `account()` returns the plan, period, usage, and checks left for the
  calling key, and a test key's sandbox limits.
- `livemode` on every result, batch, bulk job, result row, deliverability
  report, and webhook payload: `false` for a simulated answer to a test
  address at example.com, `true` for a real check.
- `checking` on batch results: addresses still being checked when the call
  answered. Call `verifyBatch` again with them to get their results.
- Types for fields the API already returns: `is_b2b`, `has_sub_addressing`,
  `sub_address_base`, `is_security_gateway`, `security_gateway`,
  `has_gravatar`, `gravatar_url`, and `domain_age` on results; `started_at`,
  `last_rerun_at`, `rerun_available_at`, `free_sample`, and `results_locked`
  on bulk jobs; and the full set on bulk result rows.
- `LiveKeyRequiredError` for a 403 `LIVE_KEY_REQUIRED`.
- Error codes `BULK_LIMIT_EXCEEDED`, `RESULTS_LOCKED`, `RERUN_COOLDOWN`,
  `INVALID_STATE`, `INVALID_DOMAIN`, `INVALID_CHECKS`, and
  `INVALID_SELECTOR`.

### Fixed

- `waitForBulkJob` returns when a job is cancelled, instead of polling until
  its timeout. `BulkJobStatus` includes `paused` and `cancelled`; a paused
  job is waited on until it resumes.
- `waitForBulkJob` with an abort signal no longer leaves an abort listener
  behind after each poll.
- A re-run asked for before its 30-minute wait (`RERUN_COOLDOWN`) is not
  retried.

## [1.0.3] - 2026-11-12

### Changed

- Source comments, which the source maps carry, use plain punctuation. The
  code is the same as 1.0.2.

## [1.0.2] - 2026-11-12

### Fixed

- `verifyWebhookSignature` and `parseWebhookEvent` take the signature header
  as your framework gives it (`string | string[] | null | undefined`), so
  `req.headers['x-eva-signature']` compiles without a cast. A missing or
  repeated header still fails the check.
- README samples compile as written (`writeFileSync` import, webhook secret).

## [1.0.1] - 2026-11-12

### Changed

- Releases are published from GitHub Actions with npm trusted publishing and
  carry provenance. The code is the same as 1.0.0.

## [1.0.0] - 2026-11-12

First release.

- `Kavik` client for single and batch checks, bulk jobs (upload a CSV or XLSX
  file, check status, fetch results as JSON or CSV, wait until done) and
  domain deliverability reports.
- Retries rate-limited and server errors with exponential backoff. A used-up
  daily or monthly allowance is never retried.
- `verifyWebhookSignature` and `parseWebhookEvent` for signed webhooks.
- Typed errors: `KavikError`, `RateLimitError`, `QuotaExceededError`,
  `DailyLimitError`, `AuthenticationError`, `NotFoundError`,
  `WebhookSignatureError`.
