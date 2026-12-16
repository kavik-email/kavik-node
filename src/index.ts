// Client
export { Kavik } from './client';

// Types
export type {
  KavikOptions,
  Account,
  SandboxLimits,
  KavikResponse,
  RateLimitInfo,
  VerificationResult,
  BatchResult,
  BulkJob,
  BulkJobResult,
  BulkJobStatus,
  BulkJobSummary,
  BulkJobControlResult,
  BulkUploadOptions,
  PollOptions,
  DomainAge,
  DomainAuditOptions,
  DomainAuditReport,
  DomainAuditCheck,
  DomainAuditStatus,
  DomainAuditSectionStatus,
  DomainAuditSeverity,
  DomainAuditCounts,
  DomainAuditSPF,
  DomainAuditSPFLookups,
  DomainAuditSPFNode,
  DomainAuditDMARC,
  DomainAuditDMARCEffective,
  DomainAuditDMARCTag,
  DomainAuditReportURI,
  DomainAuditDKIM,
  DomainAuditDKIMKey,
  DomainAuditFinding,
  DomainDeliverability,
  DomainAuth,
  SPFResult,
  DKIMResult,
  DMARCResult,
  BlacklistResult,
  BlacklistEntry,
  Grade,
  Risk,
  SmtpCheck,
  SpamTrapRisk,
  BulkJobCompletedEvent,
  WebhookSummary,
  VerifyWebhookOptions,
  RequestCallOptions,
  ErrorCode,
} from './types';

// Errors
export {
  KavikError,
  RateLimitError,
  QuotaExceededError,
  DailyLimitError,
  LiveKeyRequiredError,
  AuthenticationError,
  NotFoundError,
  WebhookSignatureError,
} from './errors';

// Webhook utilities (standalone: no client instance needed)
export { verifyWebhookSignature, parseWebhookEvent } from './webhook';
