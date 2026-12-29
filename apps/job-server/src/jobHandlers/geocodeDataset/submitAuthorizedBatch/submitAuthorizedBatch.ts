import {
  createGeocodeBatchProviderError,
  isGeocodeBatchProviderError,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { UNRESPONSIVE_HANDLER_GRACE_MS } from "@job-server/workLoop/workLoop.constants";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type {
  GeocodeBatchSubmitRequest,
  GeocodeReceiptSink,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const MAX_BATCH_ID_LENGTH = 256;
const PRINTABLE_ASCII_PATTERN = /^[!-~]+$/;
const FORBIDDEN_BATCH_ID_CHARS = /[/?#\\]/;
const URI_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/;

type SubmitAuthorizedBatchOptions = {
  submissionId: string;
  request: GeocodeBatchSubmitRequest;
  provider: GeocodeBatchProvider;
  receiptSink: GeocodeReceiptSink;
  cleanupGraceMs?: number;
};

type ObserverState = {
  isCallerSettled: boolean;
  isObserverArmed: boolean;
  hasReconciled: boolean;
  graceTimer: ReturnType<typeof setTimeout> | undefined;
  providerController: AbortController;
};

type ReconcileContext = {
  state: ObserverState;
  receiptSink: GeocodeReceiptSink;
  submissionId: string;
};

type ObservedSubmitOptions = ReconcileContext & {
  request: GeocodeBatchSubmitRequest;
  provider: GeocodeBatchProvider;
  graceMs: number;
};

function _isValidVerifiedBatchId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= MAX_BATCH_ID_LENGTH &&
    value.trim() === value &&
    PRINTABLE_ASCII_PATTERN.test(value) &&
    !FORBIDDEN_BATCH_ID_CHARS.test(value) &&
    !URI_SCHEME_PATTERN.test(value) &&
    !value.includes("://")
  );
}

function _detachObserver(
  options: Readonly<{ state: ObserverState; abortProvider: boolean }>,
): void {
  options.state.isObserverArmed = false;
  clearTimeout(options.state.graceTimer);
  options.state.graceTimer = undefined;
  if (
    options.abortProvider &&
    !options.state.providerController.signal.aborted
  ) {
    options.state.providerController.abort();
  }
}

function _reconcileSafely(
  options: Readonly<
    ReconcileContext & {
      verdict: "accepted" | "refused";
      batchId?: string;
    }
  >,
): void {
  if (!options.state.isObserverArmed || options.state.hasReconciled) {
    return;
  }
  options.state.hasReconciled = true;
  _detachObserver({ state: options.state, abortProvider: false });
  try {
    void Promise.resolve(
      options.receiptSink({
        submissionId: options.submissionId,
        verdict: options.verdict,
        ...(options.batchId === undefined ? {} : { batchId: options.batchId }),
      }),
    ).then(
      () => {},
      () => {},
    );
  } catch {
    // Late independent receipt reconciliation never leaks errors into the loop.
  }
}

function _startProviderSubmit(
  options: Readonly<{
    provider: GeocodeBatchProvider;
    request: GeocodeBatchSubmitRequest;
    providerSignal: AbortSignal;
  }>,
): Promise<{ batchId: string }> {
  try {
    return Promise.resolve(
      options.provider.submitBatch({
        ...options.request,
        signal: options.providerSignal,
      }),
    );
  } catch (error) {
    return Promise.reject(error);
  }
}

function _armGraceTimer(
  options: Readonly<{ state: ObserverState; graceMs: number }>,
): void {
  if (
    !options.state.isObserverArmed ||
    !Number.isFinite(options.graceMs) ||
    options.graceMs <= 0
  ) {
    _detachObserver({ state: options.state, abortProvider: true });
    return;
  }
  options.state.graceTimer = setTimeout(() => {
    _detachObserver({ state: options.state, abortProvider: true });
  }, options.graceMs);
  options.state.graceTimer.unref?.();
}

function _onProviderFulfilled(
  options: Readonly<
    ReconcileContext & {
      result: { batchId: string };
      resolveCaller: (value: { batchId: string }) => void;
    }
  >,
): void {
  if (!options.state.isCallerSettled) {
    options.state.isCallerSettled = true;
    _detachObserver({ state: options.state, abortProvider: false });
    options.resolveCaller(options.result);
    return;
  }
  if (_isValidVerifiedBatchId(options.result?.batchId)) {
    _reconcileSafely({
      state: options.state,
      receiptSink: options.receiptSink,
      submissionId: options.submissionId,
      verdict: "accepted",
      batchId: options.result.batchId,
    });
    return;
  }
  _detachObserver({ state: options.state, abortProvider: false });
}

function _onProviderRejected(
  options: Readonly<
    ReconcileContext & {
      error: unknown;
      rejectCaller: (error: unknown) => void;
    }
  >,
): void {
  if (!options.state.isCallerSettled) {
    options.state.isCallerSettled = true;
    _detachObserver({ state: options.state, abortProvider: false });
    options.rejectCaller(options.error);
    return;
  }
  if (
    isGeocodeBatchProviderError(options.error) &&
    options.error.classification === "refused"
  ) {
    _reconcileSafely({
      state: options.state,
      receiptSink: options.receiptSink,
      submissionId: options.submissionId,
      verdict: "refused",
    });
    return;
  }
  _detachObserver({ state: options.state, abortProvider: false });
}

function _makeCallerAbortHandler(
  options: Readonly<{
    state: ObserverState;
    graceMs: number;
    rejectCaller: (error: unknown) => void;
  }>,
): () => void {
  return () => {
    if (options.state.isCallerSettled) {
      return;
    }
    options.state.isCallerSettled = true;
    _armGraceTimer({ state: options.state, graceMs: options.graceMs });
    options.rejectCaller(
      createGeocodeBatchProviderError({
        code: "geoapify_aborted",
        classification: "ambiguous",
      }),
    );
  };
}

function _runObservedSubmit(
  options: Readonly<ObservedSubmitOptions>,
): Promise<{ batchId: string }> {
  const { state, receiptSink, submissionId, request, provider, graceMs } =
    options;
  const callerSignal = request.signal;
  return new Promise((resolve, reject) => {
    const onAbort = _makeCallerAbortHandler({
      state,
      graceMs,
      rejectCaller: reject,
    });
    callerSignal?.addEventListener("abort", onAbort, { once: true });
    void _startProviderSubmit({
      provider,
      request,
      providerSignal: state.providerController.signal,
    }).then(
      (result) => {
        callerSignal?.removeEventListener("abort", onAbort);
        _onProviderFulfilled({
          state,
          receiptSink,
          submissionId,
          result,
          resolveCaller: resolve,
        });
      },
      (error: unknown) => {
        callerSignal?.removeEventListener("abort", onAbort);
        _onProviderRejected({
          state,
          receiptSink,
          submissionId,
          error,
          rejectCaller: reject,
        });
      },
    );
  });
}

/**
 * Dispatches one previously authorized geocoding batch through `provider`
 * using an observer-owned abort signal so an arriving acceptance or certified
 * refusal can still be reconciled once through `receiptSink` within the
 * bounded post-abort grace window.
 *
 * Called by `createGeocodeDatasetJobHandler` to supply `submitAuthorized` to
 * `runGeocodeDataset`.
 */
export function submitAuthorizedBatch(
  options: Readonly<SubmitAuthorizedBatchOptions>,
): Promise<{ batchId: string }> {
  if (options.request.signal?.aborted) {
    return Promise.reject(
      createGeocodeBatchProviderError({
        code: "geoapify_aborted",
        classification: "not_dispatched",
      }),
    );
  }
  const state: ObserverState = {
    isCallerSettled: false,
    isObserverArmed: true,
    hasReconciled: false,
    graceTimer: undefined,
    providerController: new AbortController(),
  };
  return _runObservedSubmit({
    state,
    submissionId: options.submissionId,
    request: options.request,
    provider: options.provider,
    receiptSink: options.receiptSink,
    graceMs: options.cleanupGraceMs ?? UNRESPONSIVE_HANDLER_GRACE_MS,
  });
}
