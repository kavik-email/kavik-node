// ─── Configuration ─────────────────────────────────────────────

export interface KavikOptions {
  /** API key (starts with `eva_`) */
  apiKey: string;
  /** Base URL of the Kavik.email API. Default: `https://api.kavik.email` (a trailing `/api/v1` is accepted) */
  baseUrl?: string;
  /** Request timeout in milliseconds. Default: `100000`: a mail server that holds its reply can make a check take up to 90 s. */
  timeout?: number;
  /** Max automatic retries on 429/5xx. Default: `3` */
  maxRetries?: number;
  /** Base delay between retries in ms (exponential backoff). Default: `1000` */
  retryDelay?: number;
  /** Custom fetch implementation (for testing or polyfills). */
  fetch?: typeof globalThis.fetch;
}

/** @internal Resolved config with defaults applied. */
export interface ResolvedConfig {
  apiKey: string;
  baseUrl: string;
  timeout: number;
  maxRetries: number;
  retryDelay: number;
  fetch: typeof globalThis.fetch;
}

/** Per-request options passed to individual client methods. */
export interface RequestCallOptions {
  /** AbortSignal to cancel the request. */
  signal?: AbortSignal;
}

// ─── Response Wrapper ──────────────────────────────────────────

/** Every SDK method returns this wrapper. */
export interface KavikResponse<T> {
  /** The parsed response payload. */
  data: T;
  /** Rate limit information from response headers. */
  rateLimit: RateLimitInfo;
  /** The raw fetch Response for advanced use. */
  response: Response;
}

export interface RateLimitInfo {
  /** Requests allowed per minute. */
  limit: number | null;
  /** Requests remaining in current window. */
  remaining: number | null;
  /** When the rate limit window resets. */
  reset: Date | null;
  /** Seconds to wait before retrying (from Retry-After header). */
  retryAfter: number | null;
  /** PAYG credits remaining (only present when credits were deducted). */
  creditsRemaining: number | null;
}

// ─── Verification ──────────────────────────────────────────────

export type Risk = 'safe' | 'risky' | 'catchall' | 'invalid' | 'unknown';
export type SmtpCheck = 'deliverable' | 'undeliverable' | 'risky' | 'unknown';
export type SpamTrapRisk = 'low' | 'medium' | 'high';

export interface VerificationResult {
  email: string;
  /** Composite deliverability score (0–100). */
  score: number;
  risk: Risk;
  /** Why the verdict landed where it did (e.g. "catch_all", "no_mx", "greylisted"); absent for a plain deliverable. */
  reason?: string;
  syntax_valid: boolean;
  mx_found: boolean;
  smtp_check: SmtpCheck;
  is_disposable: boolean;
  is_role_account: boolean;
  is_catch_all: boolean;
  is_free_provider: boolean;
  spam_trap_risk: SpamTrapRisk;
  /** Suggested domain correction (e.g. "gmail.com" for "gmial.com"), or null. */
  suggested_correction: string | null;
  /** Domain reputation score (0–100), or null. */
  domain_reputation_score: number | null;
  /** MX hostnames for the domain. */
  mx_records: string[];
  /** Full domain deliverability analysis, or null. */
  deliverability: DomainDeliverability | null;
  /** Detected SMTP provider (e.g. "Gmail", "Microsoft 365"). */
  smtp_provider?: string | null;
  is_disabled?: boolean;
  /** The provider reported the account locked (temporary or permanent lockout). */
  is_locked?: boolean;
  is_full_inbox?: boolean;
  is_tarpitted?: boolean;
  /** SMTP response time in milliseconds. */
  response_latency_ms?: number;
  /** SMTP banner provider string. */
  banner_provider?: string | null;
  is_default_catch_all?: boolean;
  /** Double Bounce Email Box detection. */
  is_dbeb?: boolean;
  is_accept_all?: boolean;
  /** The domain is a business domain rather than a consumer mail provider. */
  is_b2b?: boolean;
  /** The address uses sub-addressing (plus addressing, such as `user+tag@example.com`). */
  has_sub_addressing?: boolean;
  /** The address without its sub-address, such as `user@example.com`; absent when there is none. */
  sub_address_base?: string | null;
  /** The domain's mail goes through a security gateway. */
  is_security_gateway?: boolean;
  /** The gateway family in front of the domain's mail server, such as `"proofpoint"`; absent when there is none. */
  security_gateway?: string;
  /** The address has a Gravatar profile image. */
  has_gravatar?: boolean;
  /** The Gravatar profile image URL; present only when `has_gravatar` is true. */
  gravatar_url?: string;
  /** When the domain was registered and how old it is; absent when the lookup found nothing. */
  domain_age?: DomainAge;
  /** `false` for a simulated answer to a test address at example.com; `true` for a real check, from a live or a test key. Absent on older servers. */
  livemode?: boolean;
}

/** The domain's registration record. */
export interface DomainAge {
  domain_name: string;
  /** Registration date (ISO 8601). */
  created_date?: string;
  updated_date?: string;
  expires_date?: string;
  /** Days since registration. */
  age_days?: number;
  registrar?: string;
  /** `high` for a domain under 30 days old, `medium` under 90 days, otherwise `low`. */
  risk_level: 'low' | 'medium' | 'high';
  /** Where the registration record came from. */
  source: string;
}

// ─── Batch ─────────────────────────────────────────────────────

export interface BatchResult {
  total: number;
  results: VerificationResult[];
  /** `false` for a simulated answer to a test address at example.com; `true` for a real check, from a live or a test key. Absent on older servers. */
  livemode?: boolean;
  /**
   * Addresses still being checked when the call answered (a mail server slow to
   * answer, or a provider that takes checks a few at a time). They are not in
   * `results` and not billed by this call. Call `verifyBatch` again with them to
   * get their results; the second call waits for the checks already running.
   * Absent when every address was answered.
   */
  checking?: string[];
}

// ─── Bulk Jobs ─────────────────────────────────────────────────

export type BulkJobStatus =
  | 'pending'
  | 'processing'
  | 'paused'
  | 'completed'
  | 'cancelled'
  | 'failed';

export interface BulkJob {
  id: string;
  api_key_id: string;
  status: BulkJobStatus;
  total_count: number;
  completed_count: number;
  file_url?: string;
  result_url?: string;
  webhook_url?: string;
  created_at: string;
  /** When the job started processing; absent while it waits. */
  started_at?: string | null;
  completed_at: string | null;
  /** When `rerunBulkJobUnknowns` last made a follow-up job from this job. */
  last_rerun_at?: string | null;
  /** When `rerunBulkJobUnknowns` becomes available: 30 minutes after the job finishes, or after its last re-run. */
  rerun_available_at?: string | null;
  /** True for a job created while the account was on the Free plan without credits. */
  free_sample?: boolean;
  /** True while the account is on the Free plan without credits: `getBulkJobSummary` gives the counts and up to 10 sample rows, and the full results unlock with any plan or credit pack. */
  results_locked?: boolean;
  /** `false` for a sandbox job of test addresses at example.com, whose results are simulated; `true` for a job of real addresses, from a live or a test key. Absent on older servers. */
  livemode?: boolean;
}

export interface BulkJobResult {
  email: string;
  score: number;
  risk: Risk;
  /** Why the verdict landed where it did (same codes as `VerificationResult.reason`); empty or absent for a plain deliverable. */
  reason?: string;
  smtp_check: SmtpCheck;
  syntax_valid?: boolean;
  mx_found?: boolean;
  is_disposable: boolean;
  is_role_account: boolean;
  is_catch_all: boolean;
  is_free_provider: boolean;
  /** The domain is a business domain rather than a consumer mail provider. */
  is_b2b?: boolean;
  spam_trap_risk: SpamTrapRisk;
  domain_reputation_score: number | null;
  suggested_correction: string | null;
  /** The recipient's mailbox provider; absent when it is not known. */
  smtp_provider?: string;
  is_disabled?: boolean;
  is_full_inbox?: boolean;
  /** The provider reported the account locked (temporary or permanent lockout). Absent on jobs that finished before Oct 14 2026. */
  is_locked?: boolean;
  has_sub_addressing?: boolean;
  /** The address without its sub-address; absent when there is none. */
  sub_address_base?: string | null;
  has_gravatar?: boolean;
  is_security_gateway?: boolean;
  /** The gateway family in front of the domain's mail server; absent when there is none. */
  security_gateway?: string;
  /** Mail server response time in milliseconds. */
  response_latency_ms?: number;
  deliverability_grade?: Grade;
  deliverability_score?: number;
  /** Days since the domain was registered. */
  domain_age_days?: number;
  domain_age_risk?: 'low' | 'medium' | 'high';
  /** `false` for a simulated answer to a test address at example.com; `true` for a real check, from a live or a test key. Absent on older servers. */
  livemode?: boolean;
}

/** A bulk job's verdict counts, from `getBulkJobSummary`. */
export interface BulkJobSummary {
  job_id: string;
  total: number;
  safe: number;
  risky: number;
  catchall: number;
  invalid: number;
  unknown: number;
  /** True for a job created while the account was on the Free plan without credits. */
  free_sample: boolean;
  /** True while the account is on the Free plan without credits; any plan or credit pack unlocks the full results. */
  results_locked: boolean;
  /** Up to 10 result rows; present only while `results_locked` is true. */
  sample?: BulkJobResult[];
  /** `false` for a sandbox job of test addresses at example.com; `true` for a job of real addresses. Absent on older servers. */
  livemode?: boolean;
}

/** The answer to `pauseBulkJob`, `resumeBulkJob`, and `cancelBulkJob`. */
export interface BulkJobControlResult {
  /** Such as `"job paused"`. */
  message: string;
  livemode?: boolean;
}

export interface BulkUploadOptions {
  /** HTTPS URL to receive a webhook when the job completes. */
  webhookUrl?: string;
  /** Override the filename in the multipart upload. Default: `"upload.csv"` */
  filename?: string;
  /** AbortSignal to cancel the upload. */
  signal?: AbortSignal;
}

export interface PollOptions {
  /** Milliseconds between status polls. Default: `5000` */
  interval?: number;
  /** Maximum total wait time in milliseconds. Default: `600000` (10 min) */
  timeout?: number;
  /** Called after each poll with the current job state. */
  onProgress?: (job: BulkJob) => void;
  /** AbortSignal to cancel polling. */
  signal?: AbortSignal;
}

// ─── Account ───────────────────────────────────────────────────

/** The limits on a test key's requests for the test addresses at example.com (present on `account()` for test keys only). */
export interface SandboxLimits {
  requests_per_minute: number;
  max_bulk_rows: number;
  max_running_jobs: number;
  max_jobs_per_hour: number;
}

/** The plan, period and checks left for the pool the calling key is charged to. */
export interface Account {
  plan: string;
  /** Describes the calling key: `true` for a live key, `false` for a test key. */
  livemode: boolean;
  /** Start of the current period (YYYY-MM-DD). */
  period_start: string;
  /** End of the current period; empty on the Free plan. */
  period_end: string;
  /** False on the Free plan. */
  allowance_renews: boolean;
  monthly_limit: number;
  total_used: number;
  /** Plan checks left plus credits; 0 for a Free account without credits. */
  remaining: number;
  pool_credits: number;
  /** The Free plan's daily cap; absent when none applies. */
  daily_limit?: number;
  daily_used: number;
  free_allowance_held: boolean;
  /** The account's per-minute check budget. */
  checks_per_minute: number;
  /** The limits on requests for the test addresses; present for test keys only. */
  sandbox?: SandboxLimits;
}

// ─── Domain Deliverability ─────────────────────────────────────

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface SPFResult {
  found: boolean;
  record?: string;
  strictness?: 'strict' | 'moderate' | 'permissive' | 'none';
}

export interface DKIMResult {
  found: boolean;
  selectors?: string[];
}

export interface DMARCResult {
  found: boolean;
  record?: string;
  policy?: 'reject' | 'quarantine' | 'none';
}

export interface DomainAuth {
  spf: SPFResult;
  dkim: DKIMResult;
  dmarc: DMARCResult;
}

export interface BlacklistEntry {
  zone: string;
  ip: string;
}

export interface BlacklistResult {
  listed: boolean;
  listed_count: number;
  total_checks: number;
  listings?: BlacklistEntry[];
}

export interface DomainDeliverability {
  domain: string;
  /** Overall deliverability score (0–100). */
  score: number;
  grade: Grade;
  authentication?: DomainAuth;
  blacklist?: BlacklistResult;
  has_mx: boolean;
  reputation_score: number | null;
  checked_at: string;
  /** `false` for a simulated answer to a test address at example.com; `true` for a real check, from a live or a test key. Absent on older servers. */
  livemode?: boolean;
}

// ─── Domain Authentication Audit ───────────────────────────────

/** A record the audit can check. */
export type DomainAuditCheck = 'spf' | 'dmarc' | 'dkim';

/** `fail` when any finding is critical, `warn` when any is a warning, `incomplete` when a requested check could not finish, otherwise `pass`. */
export type DomainAuditStatus = 'pass' | 'warn' | 'fail' | 'incomplete';

/** A section's status. `skipped` marks a record that was not requested. */
export type DomainAuditSectionStatus = 'pass' | 'warn' | 'fail' | 'missing' | 'error' | 'skipped';

export type DomainAuditSeverity = 'critical' | 'warning' | 'info';

/** Options for `getDomainAudit`. */
export interface DomainAuditOptions extends RequestCallOptions {
  /** The records to check. Leave it out for all three. */
  checks?: DomainAuditCheck[];
  /** Up to 5 DKIM selectors to look at besides the common ones, such as `selector1` or `selector1._domainkey.example.com`. Used only when DKIM is checked. */
  dkimSelectors?: string[];
}

/** A domain's SPF, DMARC, and DKIM records, read the way receiving mail servers read them. */
export interface DomainAuditReport {
  domain: string;
  /** The domain in Unicode; present only for an internationalized domain. */
  domain_unicode?: string;
  checked_at: string;
  status: DomainAuditStatus;
  counts: DomainAuditCounts;
  /** The checks that could not finish. */
  incomplete: DomainAuditCheck[];
  spf: DomainAuditSPF;
  dmarc: DomainAuditDMARC;
  dkim: DomainAuditDKIM;
  findings: DomainAuditFinding[];
  /** `false` for the fixed example.com report a test key gets; `true` for a real check. Absent on older servers. */
  livemode?: boolean;
}

export interface DomainAuditCounts {
  critical: number;
  warning: number;
  info: number;
}

export interface DomainAuditSPF {
  status: DomainAuditSectionStatus;
  /** The SPF record as published; absent when there is none. */
  record?: string;
  lookups?: DomainAuditSPFLookups;
  /** How the record ends: `-all`, `~all`, `?all`, or `+all`; absent when it has none. */
  all?: string;
  /** IPv4 addresses the record lists, counted through every include and redirect. */
  ip4_addresses?: number;
  /** IPv6 prefixes the record lists. */
  ip6_prefixes?: number;
  tree?: DomainAuditSPFNode[];
}

export interface DomainAuditSPFLookups {
  /** DNS lookups the record needs. Keeps counting past the limit. */
  count: number;
  limit: number;
  /** Lookups that returned no record. */
  void: number;
  void_limit: number;
  /** True when the true count is at least `count`. */
  partial: boolean;
}

/** One term of the SPF record, with the terms it pulls in. */
export interface DomainAuditSPFNode {
  /** Such as `include:_spf.example.com`. */
  term: string;
  domain?: string;
  /** Lookups this term costs, its own and its children's. */
  lookups: number;
  void?: number;
  unexpanded?: boolean;
  error?: string;
  children?: DomainAuditSPFNode[];
}

export interface DomainAuditDMARC {
  status: DomainAuditSectionStatus;
  /** The DMARC record receivers use, as published; absent when there is none. */
  record?: string;
  /** The name the record was found at, such as `_dmarc.example.com`. */
  found_at?: string;
  /** True when the record comes from a parent domain. */
  inherited?: boolean;
  organizational_domain?: string;
  legacy_organizational_domain?: string;
  effective?: DomainAuditDMARCEffective;
  /** Every tag of the record, with the defaults receivers assume for tags it leaves out. */
  tags?: DomainAuditDMARCTag[];
  /** Aggregate report addresses; an array when a record is found. */
  rua?: DomainAuditReportURI[];
  /** Failure report addresses; an array when a record is found. */
  ruf?: DomainAuditReportURI[];
}

/** The policy receivers apply, with defaults filled in. */
export interface DomainAuditDMARCEffective {
  p: string;
  sp: string;
  np: string;
  adkim: string;
  aspf: string;
  t: string;
  /** The policy receivers apply to mail from the audited domain. */
  applied: string;
}

export interface DomainAuditDMARCTag {
  tag: string;
  value: string;
  /** True when the record leaves the tag out and the value is the default. */
  default?: boolean;
}

export interface DomainAuditReportURI {
  /** Such as `mailto:dmarc@example.com`. */
  uri: string;
  /** True when the address is outside the domain and its organizational domain. */
  external: boolean;
  /** For an external address, whether its domain agrees to receive the reports; null when not checked or not final. */
  authorized: boolean | null;
}

export interface DomainAuditDKIM {
  /** Never `missing`: when no key is found the section is `warn`. */
  status: DomainAuditSectionStatus;
  /** Selectors looked at: the common ones plus yours. */
  selectors_checked?: number;
  /** Your selectors, cleaned up and sorted. */
  requested?: string[];
  /** One entry per key found; absent when none was found. */
  keys?: DomainAuditDKIMKey[];
  /** True when something is published under `_domainkey` at a name that was not checked. */
  selector_unknown?: boolean;
  /** True when a wildcard answers any selector with a DKIM key record. */
  wildcard?: boolean;
  /** Your selectors that the wildcard answered. */
  wildcard_matched?: string[];
}

export interface DomainAuditDKIMKey {
  selector: string;
  source: 'requested' | 'common' | 'wildcard';
  /** The key record as published, shortened when long. */
  record: string;
  /** The name the selector points to, when it is an alias. */
  alias_of?: string;
  key_type: string;
  /** Key size in bits; absent when it can't be read. */
  bits?: number;
  revoked: boolean;
  testing: boolean;
  strict: boolean;
  /** Hash algorithms the record allows; absent when it allows every one. */
  hashes?: string[];
  /** Services the key is enabled for; `*` means all. */
  services?: string[];
  /** True when receivers can use the key to check a signature. */
  valid: boolean;
}

export interface DomainAuditFinding {
  /** Such as `spf.lookup_limit_exceeded`. */
  id: string;
  /** The record the finding belongs to; `auth` marks a finding that reads more than one record. */
  check: DomainAuditCheck | 'auth';
  severity: DomainAuditSeverity;
  title: string;
  detail: string;
  evidence?: string[];
  fix: string;
  /** The standard the finding rests on. */
  ref?: string;
  /** A page that explains the finding and how to fix it, when one exists. */
  doc_url?: string;
}

// ─── Webhook Events ────────────────────────────────────────────

export interface WebhookSummary {
  safe: number;
  risky: number;
  catchall: number;
  invalid: number;
  unknown: number;
}

export interface BulkJobCompletedEvent {
  event: 'bulk_job.completed';
  job_id: string;
  status: string;
  total_count: number;
  completed_count: number;
  summary: WebhookSummary;
  result_url: string;
  timestamp: string;
  /** `false` for a sandbox job of test addresses at example.com, whose results are simulated; `true` for a job of real addresses, from a live or a test key. Absent on older servers. */
  livemode?: boolean;
}

export interface VerifyWebhookOptions {
  /** Raw request body (string or bytes). */
  payload: string | BufferSource;
  /**
   * Value of the `X-EVA-Signature` header, as your framework gives it. A
   * missing header (`undefined` or `null`) or a repeated one (an array) fails
   * the check.
   */
  signature: string | string[] | null | undefined;
  /** Your webhook signing secret. */
  secret: string;
}

// ─── Error Codes ───────────────────────────────────────────────

export type ErrorCode =
  | 'INVALID_INPUT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'PAID_PLAN_REQUIRED'
  | 'LIVE_KEY_REQUIRED'
  | 'RATE_LIMITED'
  | 'QUOTA_EXCEEDED'
  | 'DAILY_LIMIT'
  | 'NOT_FOUND'
  | 'BULK_LIMIT_EXCEEDED'
  | 'RESULTS_LOCKED'
  | 'RERUN_COOLDOWN'
  | 'INVALID_STATE'
  | 'INVALID_DOMAIN'
  | 'INVALID_CHECKS'
  | 'INVALID_SELECTOR'
  | 'INTERNAL_ERROR';
