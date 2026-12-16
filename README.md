# kavikemail

Official JavaScript and TypeScript SDK for the **Kavik.email** email verification API.

Zero dependencies. Works with Node.js 20+, Deno, Bun, and modern browsers.

## Installation

```bash
npm install kavikemail
```

## Quick Start

```typescript
import { Kavik } from 'kavikemail';

const kavik = new Kavik('eva_...');

const { data, rateLimit } = await kavik.verify('user@example.com');

console.log(data.score);        // 85
console.log(data.risk);         // "safe"
console.log(data.smtp_check);   // "deliverable"
console.log(data.is_disposable); // false
console.log(rateLimit.remaining); // 199
```

## Features

- Single email verification
- Batch verification (up to 100 emails)
- Async bulk file upload (CSV/XLSX) with polling
- Bulk job controls: summary, pause, resume, cancel, and re-run unknowns
- Test keys and `account()` for the sandbox
- Domain deliverability reports (SPF/DKIM/DMARC/blacklists)
- Domain authentication audit: SPF, DMARC, and DKIM records with findings and fixes
- Webhook signature verification (HMAC-SHA256)
- Auto-retry with exponential backoff on 429/5xx (a used-up daily or monthly allowance, or a re-run asked for too early, is not retried)
- Rate limit info on every response
- Full TypeScript types

## API Reference

### Constructor

```typescript
const kavik = new Kavik({
  apiKey: 'eva_...',           // Required
  baseUrl: 'https://...',     // Default: 'https://api.kavik.email'
  timeout: 100_000,           // Request timeout in ms (default: 100s)
  maxRetries: 3,              // Retries on 429/5xx (default: 3)
  retryDelay: 1000,           // Base retry delay in ms (default: 1s)
});

// Or pass the key first and the rest as options:
const kavik = new Kavik('eva_...', { timeout: 30_000 });
```

### Single Verification

```typescript
const { data } = await kavik.verify('user@gmail.com');

console.log(data.email);                  // "user@gmail.com"
console.log(data.score);                  // 0-100
console.log(data.risk);                   // "safe" | "risky" | "catchall" | "invalid" | "unknown"
console.log(data.smtp_check);             // "deliverable" | "undeliverable" | "risky" | "unknown"
console.log(data.is_disposable);          // false
console.log(data.is_role_account);        // false
console.log(data.is_catch_all);           // false
console.log(data.is_free_provider);       // true
console.log(data.spam_trap_risk);         // "low" | "medium" | "high"
console.log(data.suggested_correction);   // null or "gmail.com"
console.log(data.mx_records);             // ["aspmx.l.google.com", ...]
```

### Batch Verification

```typescript
const { data } = await kavik.verifyBatch([
  'user1@gmail.com',
  'user2@company.com',
  'fake@disposable.xyz',
]);

console.log(data.total);   // 3
for (const result of data.results) {
  console.log(result.email, result.risk, result.score);
}
```

### Bulk File Upload + Polling

```typescript
import { readFileSync, writeFileSync } from 'node:fs';

const csvFile = readFileSync('emails.csv');

// Upload the file
const { data: job } = await kavik.uploadBulk(csvFile, {
  webhookUrl: 'https://myapp.com/webhook/kavik', // optional
  filename: 'my-list.csv',                     // optional
});

console.log(job.id);     // "abc-123"
console.log(job.status); // "pending"

// Poll until complete
const { data: completed } = await kavik.waitForBulkJob(job.id, {
  interval: 3000,  // poll every 3s (default: 5s)
  timeout: 300_000, // max wait 5min (default: 10min)
  onProgress: (j) => {
    console.log(`${j.completed_count}/${j.total_count} processed`);
  },
});

// Download results
const { data: results } = await kavik.getBulkJobResults(completed.id);
for (const r of results) {
  console.log(r.email, r.risk, r.score);
}

// Or download as CSV
const csv = await kavik.getBulkJobResults(completed.id, 'csv');
writeFileSync('results.csv', csv);
```

### Domain Deliverability

```typescript
const { data } = await kavik.getDomainDeliverability('example.com');

console.log(data.score);                      // 85
console.log(data.grade);                      // "A"
console.log(data.authentication?.spf.found);  // true
console.log(data.authentication?.dkim.found); // true
console.log(data.authentication?.dmarc.policy); // "reject"
console.log(data.blacklist?.listed);          // false
```

### Domain Authentication Audit

Reads a domain's SPF, DMARC, and DKIM records the way receiving mail servers do and lists what is wrong with each, with a fix for every finding. DNS cannot list a domain's DKIM selectors, so the common ones are checked and you can name up to 5 more.

```typescript
const { data } = await kavik.getDomainAudit('example.com', {
  dkimSelectors: ['selector1'], // optional
  checks: ['spf', 'dmarc', 'dkim'], // optional; all three by default
});

console.log(data.status);              // "warn" ("pass", "warn", "fail", or "incomplete")
console.log(data.spf.lookups?.count);  // 7 (of the 10 DNS lookups SPF allows)
console.log(data.dmarc.effective?.applied); // "quarantine"
console.log(data.dkim.keys?.[0]?.bits);     // 2048
for (const f of data.findings) {
  console.log(f.severity, f.title, f.fix);
}
```

It counts as one verification, and it is free when every requested check could not finish. With a test key, `example.com` returns a fixed sample report.

### Bulk Job Management

```typescript
// List all jobs
const { data: jobs } = await kavik.listBulkJobs();

// Get specific job status
const { data: job } = await kavik.getBulkJob('job-id-123');

// Verdict counts (on the Free plan without credits, also up to 10 sample rows)
const { data: summary } = await kavik.getBulkJobSummary('job-id-123');
console.log(summary.safe, summary.invalid, summary.unknown);

// Pause, resume, or cancel a job
await kavik.pauseBulkJob('job-id-123');
await kavik.resumeBulkJob('job-id-123');
await kavik.cancelBulkJob('job-id-123');

// Check the unknowns of a finished job again, as a new job
// (30 minutes after it finishes; see job.rerun_available_at)
const { data: rerun } = await kavik.rerunBulkJobUnknowns('job-id-123');
await kavik.waitForBulkJob(rerun.id);
```

`waitForBulkJob` returns when the job completes, fails, or is cancelled, and keeps waiting while a job is paused. A re-run asked for too early throws a `KavikError` with code `RERUN_COOLDOWN`; `err.rateLimit.retryAfter` gives the seconds to wait.

## Webhook Verification

Verify incoming webhook signatures without instantiating the client:

```typescript
import { verifyWebhookSignature, parseWebhookEvent } from 'kavikemail';
import type { BulkJobCompletedEvent } from 'kavikemail';

// Option 1: Verify only
const isValid = await verifyWebhookSignature({
  payload: rawBody,
  signature: req.headers['x-eva-signature'],
  secret: process.env.KAVIK_WEBHOOK_SECRET!,
});

// Option 2: Verify + parse in one step
const event = await parseWebhookEvent<BulkJobCompletedEvent>({
  payload: rawBody,
  signature: req.headers['x-eva-signature'],
  secret: process.env.KAVIK_WEBHOOK_SECRET!,
});

console.log(event.job_id);
console.log(event.summary); // { safe: 800, risky: 100, catchall: 50, invalid: 50, unknown: 12 }
```

### Express.js Example

```typescript
import express from 'express';
import { parseWebhookEvent } from 'kavikemail';
import type { BulkJobCompletedEvent } from 'kavikemail';

const app = express();

app.post('/webhook/kavik', express.text({ type: '*/*' }), async (req, res) => {
  try {
    const event = await parseWebhookEvent<BulkJobCompletedEvent>({
      payload: req.body,
      signature: req.headers['x-eva-signature'],
      secret: process.env.KAVIK_WEBHOOK_SECRET!,
    });

    console.log(`Job ${event.job_id} completed:`, event.summary);
    res.sendStatus(200);
  } catch (err) {
    console.error('Invalid webhook:', err);
    res.sendStatus(401);
  }
});
```

## Testing

Build against the API with a test key. Create one on the **API keys** page of the dashboard: it starts with `eva_test_`. On the Free plan, a test key checks real addresses from your 300 free checks, up to 50 a day, and the test addresses at `example.com` answer with simulated results for free. Nothing is charged for a simulated answer. With a plan or a credit pack you use live keys, and test keys work too and spend the same checks. A list that mixes test addresses with real ones is refused with `INVALID_INPUT`, so use separate requests for each.

```typescript
import { Kavik } from 'kavikemail';

const kavik = new Kavik(process.env.KAVIK_TEST_KEY);

const { data } = await kavik.verify('safe@example.com');
console.log(data.risk);     // "safe"
console.log(data.livemode); // false

// Plan, usage and, for a test key, the sandbox limits
const { data: account } = await kavik.account();
console.log(account.livemode, account.sandbox?.max_bulk_rows); // false 1000

// A real address is checked for real, from your account's checks
const { data: real } = await kavik.verify('jane@acmecorp.com');
console.log(real.livemode); // true
```

Every verification result, batch, bulk job, bulk result row, domain deliverability report and webhook payload carries `livemode`: `false` for a simulated test-address answer, `true` for a real check. An older server leaves it out, and then it is undefined. The full list of test addresses (`safe@example.com`, `catch_all@example.com`, `mailbox_not_found@example.com` and more) is at https://kavik.email/docs/sandbox/.

## Error Handling

All API errors are thrown as typed error classes:

```typescript
import {
  Kavik,
  KavikError,
  RateLimitError,
  QuotaExceededError,
  AuthenticationError,
  NotFoundError,
  LiveKeyRequiredError,
} from 'kavikemail';

const kavik = new Kavik('eva_...');

try {
  const { data } = await kavik.verify('test@example.com');
} catch (err) {
  if (err instanceof RateLimitError) {
    // Per-minute rate limit hit: wait and retry
    console.log(`Rate limited. Retry after ${err.retryAfter}s`);
    console.log(`Remaining: ${err.rateLimit?.remaining}`);
  } else if (err instanceof QuotaExceededError) {
    // Monthly quota exhausted, no PAYG credits left
    console.log('Quota exceeded. Purchase credit packs to continue.');
  } else if (err instanceof KavikError && err.code === 'DAILY_LIMIT') {
    // Free account without credits: today's 50 free checks are used.
    // They come back at 00:00 UTC; a plan or a credit pack removes the cap.
    console.log('Daily limit reached. Try again after 00:00 UTC.');
  } else if (err instanceof LiveKeyRequiredError) {
    // No longer sent; older servers refuse real addresses on a test key
    console.log('This server needs a live key for real addresses.');
  } else if (err instanceof AuthenticationError) {
    // Invalid or missing API key
    console.log('Check your API key');
  } else if (err instanceof NotFoundError) {
    // Resource not found (e.g., invalid bulk job ID)
    console.log('Not found');
  } else if (err instanceof KavikError) {
    // Other API error
    console.log(err.message, err.code, err.status);
  }
}
```

## Rate Limit Info

Every response includes rate limit data:

```typescript
const { data, rateLimit } = await kavik.verify('user@example.com');

console.log(rateLimit.limit);             // 200 (per-minute limit)
console.log(rateLimit.remaining);         // 199
console.log(rateLimit.reset);             // Date object
console.log(rateLimit.creditsRemaining);  // null or number (PAYG credits)
```

## Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiKey` | `string` | none | **Required.** Your Kavik.email API key (starts with `eva_`). |
| `baseUrl` | `string` | `https://api.kavik.email` | API base URL. |
| `timeout` | `number` | `100000` | Request timeout (ms). A check can take up to 90 s when the mail server holds its reply. |
| `maxRetries` | `number` | `3` | Max retries on 429/5xx errors. `DAILY_LIMIT` and `QUOTA_EXCEEDED` are never retried, and no single wait is longer than 60 s. |
| `retryDelay` | `number` | `1000` | Base delay (ms) for exponential backoff. |
| `fetch` | `function` | `globalThis.fetch` | Custom fetch implementation. |

## Runtime Support

| Runtime | Version | Notes |
|---------|---------|-------|
| Node.js | >= 18 | Native `fetch` and `crypto.subtle` |
| Deno | >= 1.28 | Full support |
| Bun | >= 1.0 | Full support |
| Browsers | Modern | Chrome 63+, Firefox 57+, Safari 11.1+ |

## Changelog

See [CHANGELOG.md](https://github.com/kavik-email/kavik-node/blob/main/CHANGELOG.md).

## License

MIT
