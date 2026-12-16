// Type-level checks, compiled by `npm run typecheck` (tsconfig.check.json),
// never run. Each line is how a user writes it from the docs.
import { Kavik } from '../src/index';

// process.env.KAVIK_API_KEY is `string | undefined`; it must compile and the
// constructor throws at runtime when the key is missing.
declare const fromEnv: string | undefined;
export const fromDocs = () => new Kavik(fromEnv);
export const withOptions = () => new Kavik(fromEnv, { timeout: 30_000 });
export const asObject = () => new Kavik({ apiKey: 'eva_test' });

// Node types a request header as `string | string[] | undefined` and fetch's
// Headers.get() returns `string | null`. Both go in as they are; anything but a
// single string fails the check at runtime.
import { verifyWebhookSignature, parseWebhookEvent } from '../src/index';
declare const nodeHeader: string | string[] | undefined;
declare const fetchHeader: string | null;
export const fromNode = () => verifyWebhookSignature({ payload: '{}', signature: nodeHeader, secret: 's' });
export const fromFetch = () => parseWebhookEvent({ payload: '{}', signature: fetchHeader, secret: 's' });

// Sandbox: account() and livemode. `livemode` is optional so a result from an
// older server still type-checks.
import type { Account, VerificationResult, BatchResult, BulkJob, BulkJobResult } from '../src/index';
import { LiveKeyRequiredError } from '../src/index';
export const accountCall = async (k: Kavik): Promise<Account> => (await k.account()).data;
export const modeOnResult = (r: VerificationResult): boolean | undefined => r.livemode;
export const modeOnBatch = (r: BatchResult): boolean | undefined => r.livemode;
export const modeOnJob = (r: BulkJob): boolean | undefined => r.livemode;
export const modeOnRow = (r: BulkJobResult): boolean | undefined => r.livemode;
export const isLiveKeyError = (e: unknown) => e instanceof LiveKeyRequiredError && e.status === 403;
import type { DomainDeliverability } from '../src/index';
export const modeOnReport = (r: DomainDeliverability): boolean | undefined => r.livemode;

// Domain authentication audit, bulk job controls, and the fields every
// result, job, and result row carries.
import type {
  BulkJobStatus,
  BulkJobSummary,
  BulkJobControlResult,
  DomainAuditReport,
  DomainAuditOptions,
  ErrorCode,
} from '../src/index';
export const auditCall = async (k: Kavik): Promise<DomainAuditReport> =>
  (await k.getDomainAudit('example.com', { checks: ['spf', 'dkim'], dkimSelectors: ['s1'] })).data;
export const auditOptions: DomainAuditOptions = { checks: ['dmarc'] };
export const auditFinding = (r: DomainAuditReport): 'critical' | 'warning' | 'info' => r.findings[0].severity;
export const auditKeyBits = (r: DomainAuditReport): number | undefined => r.dkim.keys?.[0]?.bits;
export const auditApplied = (r: DomainAuditReport): string | undefined => r.dmarc.effective?.applied;
export const auditLookups = (r: DomainAuditReport): number | undefined => r.spf.lookups?.count;
export const auditAuthorized = (r: DomainAuditReport): boolean | null | undefined => r.dmarc.rua?.[0]?.authorized;
export const pauseCall = async (k: Kavik): Promise<BulkJobControlResult> => (await k.pauseBulkJob('j')).data;
export const resumeCall = async (k: Kavik): Promise<string> => (await k.resumeBulkJob('j')).data.message;
export const cancelCall = async (k: Kavik): Promise<string> => (await k.cancelBulkJob('j')).data.message;
export const summaryCall = async (k: Kavik): Promise<BulkJobSummary> => (await k.getBulkJobSummary('j')).data;
export const rerunCall = async (k: Kavik): Promise<BulkJob> => (await k.rerunBulkJobUnknowns('j')).data;
export const pausedStatus: BulkJobStatus = 'paused';
export const cancelledStatus: BulkJobStatus = 'cancelled';
export const newCodes: ErrorCode[] = [
  'RERUN_COOLDOWN',
  'RESULTS_LOCKED',
  'BULK_LIMIT_EXCEEDED',
  'INVALID_STATE',
  'INVALID_DOMAIN',
  'INVALID_CHECKS',
  'INVALID_SELECTOR',
];
export const resultFields = (r: VerificationResult) => [
  r.is_b2b,
  r.is_security_gateway,
  r.security_gateway,
  r.has_gravatar,
  r.gravatar_url,
  r.has_sub_addressing,
  r.sub_address_base,
  r.domain_age?.age_days,
  r.domain_age?.risk_level,
];
export const jobFields = (j: BulkJob) => [
  j.started_at,
  j.last_rerun_at,
  j.rerun_available_at,
  j.free_sample,
  j.results_locked,
];
export const rowFields = (r: BulkJobResult) => [
  r.reason,
  r.syntax_valid,
  r.mx_found,
  r.is_b2b,
  r.smtp_provider,
  r.is_disabled,
  r.is_full_inbox,
  r.has_sub_addressing,
  r.sub_address_base,
  r.has_gravatar,
  r.is_security_gateway,
  r.security_gateway,
  r.response_latency_ms,
  r.deliverability_grade,
  r.deliverability_score,
  r.domain_age_days,
  r.domain_age_risk,
];
