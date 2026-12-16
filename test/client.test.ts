import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Kavik } from '../src/client.ts';
import { KavikError, NotFoundError, LiveKeyRequiredError } from '../src/errors.ts';

/** A fetch that answers every call with `status`/`body` and records each URL and method. */
function recorder(
  status = 200,
  body: unknown = { data: [] },
  headers: Record<string, string> = {},
) {
  const urls: string[] = [];
  const methods: string[] = [];
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    urls.push(String(url));
    methods.push(init?.method ?? 'GET');
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  }) as typeof globalThis.fetch;
  return { fetch, urls, methods };
}

/** A fetch that answers 200 with each body in turn (the last one repeats) and counts calls. */
function sequence(bodies: unknown[]) {
  let n = 0;
  const fetch = (async () => {
    const body = bodies[Math.min(n, bodies.length - 1)];
    n++;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof globalThis.fetch;
  return { fetch, calls: () => n };
}

test('a bare key talks to api.kavik.email', async () => {
  const r = recorder();
  await new Kavik('eva_test', { fetch: r.fetch }).listBulkJobs();
  assert.equal(r.urls[0], 'https://api.kavik.email/api/v1/verify/async');
});

test('an options object and a custom host still work', async () => {
  const r = recorder();
  await new Kavik({
    apiKey: 'eva_test',
    baseUrl: 'https://example.test/',
    fetch: r.fetch,
  }).listBulkJobs();
  assert.equal(r.urls[0], 'https://example.test/api/v1/verify/async');
});

test('the API docs base URL with /api/v1 is accepted', async () => {
  const r = recorder();
  await new Kavik('eva_test', {
    baseUrl: 'https://api.kavik.email/api/v1/',
    fetch: r.fetch,
  }).listBulkJobs();
  assert.equal(r.urls[0], 'https://api.kavik.email/api/v1/verify/async');
});

test('a missing key throws', () => {
  assert.throws(() => new Kavik(''), /apiKey is required/);
  assert.throws(() => new Kavik({ apiKey: '' }), /apiKey is required/);
  assert.throws(() => new Kavik(undefined), /apiKey is required/);
});

test('API errors are KavikError', async () => {
  const r = recorder(404, { error: 'not found', code: 'NOT_FOUND' });
  await assert.rejects(
    new Kavik('eva_test', { fetch: r.fetch, maxRetries: 0 }).getBulkJob('x'),
    (e: unknown) => e instanceof NotFoundError && e instanceof KavikError,
  );
});

// ─── Sandbox: account(), livemode, LiveKeyRequiredError ────────

const ACCOUNT = {
  plan: 'free',
  livemode: false,
  period_start: '2026-11-01',
  period_end: '',
  allowance_renews: false,
  monthly_limit: 300,
  total_used: 12,
  remaining: 0,
  pool_credits: 0,
  daily_limit: 25,
  daily_used: 3,
  free_allowance_held: true,
  checks_per_minute: 10,
  sandbox: {
    requests_per_minute: 60,
    max_bulk_rows: 1000,
    max_running_jobs: 3,
    max_jobs_per_hour: 20,
  },
};

test('account() reads GET /api/v1/account and keeps every field', async () => {
  const r = recorder(200, { data: ACCOUNT });
  const res = await new Kavik('eva_test_x', { fetch: r.fetch }).account();
  assert.equal(r.urls[0], 'https://api.kavik.email/api/v1/account');
  assert.deepEqual(res.data, ACCOUNT);
  assert.equal(res.data.livemode, false);
  assert.equal(res.data.sandbox?.max_bulk_rows, 1000);
});

test('account() on a live key has no sandbox block', async () => {
  const live = { ...ACCOUNT, livemode: true, sandbox: undefined, daily_limit: undefined };
  const r = recorder(200, { data: live });
  const res = await new Kavik('eva_your_live_key', { fetch: r.fetch }).account();
  assert.equal(res.data.livemode, true);
  assert.equal(res.data.sandbox, undefined);
});

test('a 403 LIVE_KEY_REQUIRED throws LiveKeyRequiredError and is not retried', async () => {
  const r = recorder(403, {
    error: 'jane@acmecorp.com is a real address, and this is a test key.',
    code: 'LIVE_KEY_REQUIRED',
  });
  await assert.rejects(
    new Kavik('eva_test_x', { fetch: r.fetch, maxRetries: 3, retryDelay: 1 }).verify(
      'jane@acmecorp.com',
    ),
    (e: unknown) =>
      e instanceof LiveKeyRequiredError &&
      e instanceof KavikError &&
      e.code === 'LIVE_KEY_REQUIRED' &&
      e.status === 403,
  );
  assert.equal(r.urls.length, 1);
});

test('a result with livemode false parses, and one without it still does', async () => {
  const withMode = { email: 'safe@example.com', score: 99, risk: 'safe', livemode: false };
  const r1 = recorder(200, { data: withMode });
  const a = await new Kavik('eva_test_x', { fetch: r1.fetch }).verify('safe@example.com');
  assert.equal(a.data.livemode, false);

  const old = { email: 'a@b.com', score: 80, risk: 'safe' };
  const r2 = recorder(200, { data: old });
  const b = await new Kavik('eva_your_live_key', { fetch: r2.fetch }).verify('a@b.com');
  assert.equal(b.data.livemode, undefined);
});

test('a deliverability report parses with livemode false and without it', async () => {
  const base = { domain: 'example.com', score: 90, grade: 'A', has_mx: true, reputation_score: null, checked_at: '2026-11-14T00:00:00Z' };
  const r1 = recorder(200, { data: { ...base, livemode: false } });
  const a = await new Kavik('eva_test_x', { fetch: r1.fetch }).getDomainDeliverability('example.com');
  assert.equal(a.data.livemode, false);
  const r2 = recorder(200, { data: base });
  const b = await new Kavik('eva_your_live_key', { fetch: r2.fetch }).getDomainDeliverability('example.com');
  assert.equal(b.data.livemode, undefined);
});

// ─── Domain authentication audit ───────────────────────────────

const AUDIT = {
  domain: 'example.com',
  checked_at: '2026-12-16T00:00:00Z',
  status: 'warn',
  counts: { critical: 0, warning: 1, info: 0 },
  incomplete: [],
  spf: {
    status: 'pass',
    record: 'v=spf1 -all',
    lookups: { count: 0, limit: 10, void: 0, void_limit: 2, partial: false },
    all: '-all',
  },
  dmarc: {
    status: 'warn',
    record: 'v=DMARC1; p=none',
    found_at: '_dmarc.example.com',
    inherited: false,
    rua: [],
    ruf: [],
  },
  dkim: { status: 'warn', selectors_checked: 30 },
  findings: [
    {
      id: 'dmarc.policy_none',
      check: 'dmarc',
      severity: 'warning',
      title: 'DMARC policy is none',
      detail: 'Receivers take no action on mail that fails DMARC.',
      fix: 'Move to p=quarantine once reports look clean.',
    },
  ],
  livemode: true,
};

test('getDomainAudit() reads GET /api/v1/domain/{domain}/audit and keeps the report', async () => {
  const r = recorder(200, { data: AUDIT });
  const res = await new Kavik('eva_test_x', { fetch: r.fetch }).getDomainAudit('example.com');
  assert.equal(r.methods[0], 'GET');
  assert.equal(r.urls[0], 'https://api.kavik.email/api/v1/domain/example.com/audit');
  assert.deepEqual(res.data, AUDIT);
  assert.equal(res.data.findings[0].severity, 'warning');
});

test('getDomainAudit() sends checks and dkimSelectors as comma lists', async () => {
  const r = recorder(200, { data: AUDIT });
  await new Kavik('eva_test_x', { fetch: r.fetch }).getDomainAudit('example.com', {
    checks: ['dmarc', 'dkim'],
    dkimSelectors: ['selector1', 's2'],
  });
  const url = new URL(r.urls[0]);
  assert.equal(url.pathname, '/api/v1/domain/example.com/audit');
  assert.equal(url.searchParams.get('checks'), 'dmarc,dkim');
  assert.equal(url.searchParams.get('dkim_selectors'), 'selector1,s2');
});

test('getDomainAudit() leaves out empty checks and selectors', async () => {
  const r = recorder(200, { data: AUDIT });
  await new Kavik('eva_test_x', { fetch: r.fetch }).getDomainAudit('example.com', {
    checks: [],
    dkimSelectors: [],
  });
  assert.equal(r.urls[0], 'https://api.kavik.email/api/v1/domain/example.com/audit');
});

// ─── Bulk job controls ─────────────────────────────────────────

test('pauseBulkJob, resumeBulkJob and cancelBulkJob POST to the job routes', async () => {
  const calls = [
    ['pause', (k: Kavik) => k.pauseBulkJob('job 1')],
    ['resume', (k: Kavik) => k.resumeBulkJob('job 1')],
    ['cancel', (k: Kavik) => k.cancelBulkJob('job 1')],
  ] as const;
  for (const [route, call] of calls) {
    const r = recorder(200, { data: { message: `job ${route}d`, livemode: true } });
    const res = await call(new Kavik('eva_test_x', { fetch: r.fetch }));
    assert.equal(r.methods[0], 'POST');
    assert.equal(r.urls[0], `https://api.kavik.email/api/v1/verify/async/job%201/${route}`);
    assert.equal(res.data.message, `job ${route}d`);
  }
});

test('getBulkJobSummary() reads GET .../summary with its sample rows', async () => {
  const summary = {
    job_id: 'j1',
    total: 3,
    safe: 1,
    risky: 0,
    catchall: 1,
    invalid: 1,
    unknown: 0,
    free_sample: true,
    results_locked: true,
    sample: [{ email: 'a@b.com', score: 95, risk: 'safe', reason: '', mx_found: true }],
    livemode: true,
  };
  const r = recorder(200, { data: summary });
  const res = await new Kavik('eva_test_x', { fetch: r.fetch }).getBulkJobSummary('j1');
  assert.equal(r.methods[0], 'GET');
  assert.equal(r.urls[0], 'https://api.kavik.email/api/v1/verify/async/j1/summary');
  assert.deepEqual(res.data, summary);
});

test('rerunBulkJobUnknowns() POSTs .../rerun-unknowns and returns the follow-up job', async () => {
  const job = { id: 'j2', status: 'pending', total_count: 4, completed_count: 0, created_at: '2026-12-16T00:00:00Z' };
  const r = recorder(201, { data: job });
  const res = await new Kavik('eva_test_x', { fetch: r.fetch }).rerunBulkJobUnknowns('j1');
  assert.equal(r.methods[0], 'POST');
  assert.equal(r.urls[0], 'https://api.kavik.email/api/v1/verify/async/j1/rerun-unknowns');
  assert.equal(res.data.id, 'j2');
});

test('a 429 RERUN_COOLDOWN is not retried and keeps Retry-After', async () => {
  const r = recorder(
    429,
    { error: 'Re-run is available 30 minutes after the job finishes.', code: 'RERUN_COOLDOWN' },
    { 'Retry-After': '1500' },
  );
  await assert.rejects(
    new Kavik('eva_test_x', { fetch: r.fetch, maxRetries: 3, retryDelay: 1 }).rerunBulkJobUnknowns('j1'),
    (e: unknown) =>
      e instanceof KavikError &&
      e.code === 'RERUN_COOLDOWN' &&
      e.status === 429 &&
      e.rateLimit?.retryAfter === 1500,
  );
  assert.equal(r.urls.length, 1);
});

// ─── waitForBulkJob ────────────────────────────────────────────

const JOB = { id: 'j1', total_count: 2, completed_count: 1, created_at: '2026-12-16T00:00:00Z' };

test('waitForBulkJob() stops on a cancelled job', async () => {
  const s = sequence([{ data: { ...JOB, status: 'cancelled' } }]);
  const res = await new Kavik('eva_test_x', { fetch: s.fetch }).waitForBulkJob('j1', {
    interval: 1,
    timeout: 2_000,
  });
  assert.equal(res.data.status, 'cancelled');
  assert.equal(s.calls(), 1);
});

test('waitForBulkJob() keeps waiting through a pause', async () => {
  const s = sequence([
    { data: { ...JOB, status: 'paused' } },
    { data: { ...JOB, status: 'processing' } },
    { data: { ...JOB, status: 'completed', completed_count: 2 } },
  ]);
  const res = await new Kavik('eva_test_x', { fetch: s.fetch }).waitForBulkJob('j1', {
    interval: 1,
    timeout: 2_000,
  });
  assert.equal(res.data.status, 'completed');
  assert.equal(s.calls(), 3);
});

test('waitForBulkJob() with a signal leaves no abort listener behind', async () => {
  const { getEventListeners } = await import('node:events');
  const controller = new AbortController();
  const bodies = Array.from({ length: 15 }, () => ({ data: { ...JOB, status: 'processing' } }));
  bodies.push({ data: { ...JOB, status: 'completed', completed_count: 2 } });
  const s = sequence(bodies);
  await new Kavik('eva_test_x', { fetch: s.fetch }).waitForBulkJob('j1', {
    interval: 1,
    timeout: 5_000,
    signal: controller.signal,
  });
  assert.equal(s.calls(), 16);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
});
