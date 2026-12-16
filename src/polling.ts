import { KavikError } from './errors';
import type { BulkJob, KavikResponse, PollOptions } from './types';

/** A job in one of these states never changes again. A paused job can resume. */
const FINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
}

/** Wait `ms`, or reject when `signal` aborts first. Leaves no listener behind. */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (!signal) {
      setTimeout(resolve, ms);
      return;
    }
    if (signal.aborted) {
      reject(abortReason(signal));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortReason(signal));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Poll a bulk job until it reaches a final state (completed, failed, or
 * cancelled).
 * @internal Used by Kavik.waitForBulkJob
 */
export async function pollBulkJob(
  getter: (id: string) => Promise<KavikResponse<BulkJob>>,
  jobId: string,
  options: PollOptions = {},
): Promise<KavikResponse<BulkJob>> {
  const interval = options.interval ?? 5000;
  const timeout = options.timeout ?? 600_000;
  const signal = options.signal;
  const start = Date.now();

  while (Date.now() - start < timeout) {
    if (signal?.aborted) {
      throw abortReason(signal);
    }

    const result = await getter(jobId);

    if (options.onProgress) {
      options.onProgress(result.data);
    }

    if (FINAL_STATUSES.has(result.data.status)) {
      return result;
    }

    await wait(interval, signal);
  }

  throw new KavikError(
    `Bulk job ${jobId} did not complete within ${timeout}ms`,
    'INTERNAL_ERROR',
    0,
  );
}
