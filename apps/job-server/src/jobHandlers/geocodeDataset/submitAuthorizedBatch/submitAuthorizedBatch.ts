import {
  createGeocodeBatchProviderError,
  isGeocodeBatchProviderError,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider";
import { GeocodeInputValidation } from "@job-server/jobHandlers/geocodeDataset/GeocodeInputValidation/GeocodeInputValidation";
import { UNRESPONSIVE_HANDLER_GRACE_MS } from "@job-server/workLoop/workLoop.constants";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider";
import type {
  AuthorizedBatchSubmitResult,
  GeocodeBatchSubmitRequest,
  GeocodeReceiptSink,
  GeocodeSettlementOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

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
): Promise<GeocodeSettlementOutcome | undefined> {
  if (!options.state.isObserverArmed || options.state.hasReconciled) {
    return Promise.resolve(undefined);
  }
  options.state.hasReconciled = true;
  _detachObserver({ state: options.state, abortProvider: false });
  try {
    return Promise.resolve(
      options.receiptSink({
        submissionId: options.submissionId,
        verdict: options.verdict,
        ...(options.batchId === undefined ? {} : { batchId: options.batchId }),
      }),
    ).then(
      (outcome) => {
        return outcome;
      },
      () => {
        return undefined;
      },
    );
  } catch {
    // Late independent receipt reconciliation never leaks errors into the loop.
    return Promise.resolve(undefined);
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
      resolveCaller: (value: AuthorizedBatchSubmitResult) => void;
    }
  >,
): void {
  const batchId = options.result?.batchId;
  if (GeocodeInputValidation.isValidGeocodeBatchId(batchId)) {
    const confirmedLookupCount = _reconcileSafely({
      state: options.state,
      receiptSink: options.receiptSink,
      submissionId: options.submissionId,
      verdict: "accepted",
      batchId,
    }).then((outcome) => {
      return outcome?.kind === "accepted" &&
        outcome.batchId === batchId &&
        Number.isSafeInteger(outcome.lookupCount) &&
        outcome.lookupCount >= 1
        ? outcome.lookupCount
        : undefined;
    });
    if (!options.state.isCallerSettled) {
      options.state.isCallerSettled = true;
      options.resolveCaller({ batchId, confirmedLookupCount });
    }
    return;
  }
  _detachObserver({ state: options.state, abortProvider: false });
  if (!options.state.isCallerSettled) {
    options.state.isCallerSettled = true;
    options.resolveCaller({ batchId });
  }
}

function _onProviderRejected(
  options: Readonly<
    ReconcileContext & {
      error: unknown;
      rejectCaller: (error: unknown) => void;
    }
  >,
): void {
  const isCertifiedNonAcceptance =
    isGeocodeBatchProviderError(options.error) &&
    (options.error.classification === "refused" ||
      options.error.classification === "not_dispatched");
  if (isCertifiedNonAcceptance) {
    void _reconcileSafely({
      state: options.state,
      receiptSink: options.receiptSink,
      submissionId: options.submissionId,
      verdict: "refused",
    });
  } else {
    _detachObserver({ state: options.state, abortProvider: false });
  }
  if (!options.state.isCallerSettled) {
    options.state.isCallerSettled = true;
    options.rejectCaller(options.error);
  }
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
): Promise<AuthorizedBatchSubmitResult> {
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
 * using an observer-owned abort signal so every acquired verified acceptance
 * or certified refusal / non-dispatch is reconciled once through `receiptSink`
 * (on live receipt or within the bounded post-abort grace window) without
 * blocking caller settlement.
 *
 * Called by `createGeocodeDatasetJobHandler` to supply `submitAuthorized` to
 * `runGeocodeDataset`.
 */
export function submitAuthorizedBatch(
  options: Readonly<SubmitAuthorizedBatchOptions>,
): Promise<AuthorizedBatchSubmitResult> {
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
