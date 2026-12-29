import {
  cancelGeoapifyResponseBody,
  makeGeoapifyFailureFromAbortCause,
  readGeoapifyResponseText,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/geoapifyBatchRequestHelpers";
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { AbortRaceHelpers } from "@job-server/workLoop/AbortRaceHelpers/AbortRaceHelpers";
import type {
  BatchRequestAbortCause,
  BatchRequestDeadline,
  CertifiedRefusalPredicate,
  PostDispatchClassification,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/geoapifyBatchRequestHelpers";
import type { GeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";

type ExecuteGeoapifyBatchRequestOptions = {
  url: URL;
  init: Omit<RequestInit, "signal">;
  fetchFn: typeof fetch;
  requestTimeoutMs: number;
  maxResponseBytes: number;
  callerSignal?: AbortSignal;
  postDispatchClassification: PostDispatchClassification;
  isCertifiedRefusal?: CertifiedRefusalPredicate;
};

function _startDeadlineSignals(
  options: Readonly<{ requestTimeoutMs: number; callerSignal?: AbortSignal }>,
): {
  controller: AbortController;
  getCause: () => BatchRequestAbortCause;
  latchTimeout: () => void;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let abortCause: BatchRequestAbortCause;
  const getCause = () => {
    return abortCause;
  };
  if (options.callerSignal?.aborted) {
    abortCause = "aborted";
    controller.abort();
    return { controller, getCause, latchTimeout: () => {}, cleanup: () => {} };
  }
  const latchTimeout = () => {
    abortCause ??= "timeout";
    controller.abort();
  };
  const onCallerAbort = () => {
    abortCause ??= "aborted";
    controller.abort();
  };
  const timeoutId = setTimeout(latchTimeout, options.requestTimeoutMs);
  options.callerSignal?.addEventListener("abort", onCallerAbort, {
    once: true,
  });
  return {
    controller,
    getCause,
    latchTimeout,
    cleanup: () => {
      clearTimeout(timeoutId);
      options.callerSignal?.removeEventListener("abort", onCallerAbort);
    },
  };
}

function _createDeadline(
  options: Readonly<{ requestTimeoutMs: number; callerSignal?: AbortSignal }>,
): BatchRequestDeadline {
  const startedAt = performance.now();
  const signals = _startDeadlineSignals(options);
  const hasElapsed = () => {
    return performance.now() - startedAt >= options.requestTimeoutMs;
  };
  return {
    signal: signals.controller.signal,
    getAbortCause: () => {
      if (signals.getCause() === undefined && hasElapsed()) {
        signals.latchTimeout();
      }
      return signals.getCause();
    },
    isExpiredOrAborted: () => {
      if (signals.controller.signal.aborted) {
        return true;
      }
      if (hasElapsed()) {
        signals.latchTimeout();
        return true;
      }
      return false;
    },
    cleanup: signals.cleanup,
  };
}

function _isCertifiedRefusalStatus(
  options: Readonly<{
    status: number;
    isCertifiedRefusal?: CertifiedRefusalPredicate;
  }>,
): boolean {
  if (options.isCertifiedRefusal === undefined) {
    return false;
  }
  try {
    return options.isCertifiedRefusal({ status: options.status }) === true;
  } catch {
    return false;
  }
}

function _startFetchWithLateCancel(
  options: Readonly<{
    request: Readonly<ExecuteGeoapifyBatchRequestOptions>;
    signal: AbortSignal;
    isAbandoned: () => boolean;
  }>,
): Promise<Response> | undefined {
  let fetchPromise: Promise<Response>;
  try {
    fetchPromise = Promise.resolve(
      options.request.fetchFn(options.request.url, {
        ...options.request.init,
        signal: options.signal,
      }),
    );
  } catch {
    return undefined;
  }
  void fetchPromise.then(
    (lateResponse) => {
      if (options.isAbandoned() || options.signal.aborted) {
        cancelGeoapifyResponseBody(lateResponse);
      }
    },
    () => {},
  );
  return fetchPromise;
}

async function _awaitFetchResponse(
  options: Readonly<{
    request: Readonly<ExecuteGeoapifyBatchRequestOptions>;
    deadline: BatchRequestDeadline;
  }>,
): Promise<Response | undefined> {
  let didAbandon = false;
  const fetchPromise = _startFetchWithLateCancel({
    request: options.request,
    signal: options.deadline.signal,
    isAbandoned: () => {
      return didAbandon;
    },
  });
  if (fetchPromise === undefined) {
    return undefined;
  }
  try {
    const raced = await AbortRaceHelpers.awaitOrAbort({
      promise: fetchPromise,
      signal: options.deadline.signal,
    });
    if (raced.aborted) {
      didAbandon = true;
      return undefined;
    }
    if (options.deadline.signal.aborted) {
      cancelGeoapifyResponseBody(raced.value);
      return undefined;
    }
    return raced.value;
  } catch {
    return undefined;
  }
}

function _readResponseStatusMetadata(
  response: Response,
): { isRedirect: boolean; status: number } | undefined {
  try {
    if (response === null || response === undefined) {
      return undefined;
    }
    const status = response.status;
    const isRedirect =
      response.redirected === true ||
      response.type === "opaqueredirect" ||
      (status >= 300 && status < 400);
    return { isRedirect, status };
  } catch {
    return undefined;
  }
}

function _makeNonOkStatusError(
  options: Readonly<{
    status: number;
    classification: PostDispatchClassification;
    isCertifiedRefusal?: CertifiedRefusalPredicate;
  }>,
): GeocodeBatchProviderError {
  if (
    _isCertifiedRefusalStatus({
      status: options.status,
      isCertifiedRefusal: options.isCertifiedRefusal,
    })
  ) {
    return createGeocodeBatchProviderError({
      code: "geoapify_refused",
      classification: "refused",
    });
  }
  return createGeocodeBatchProviderError({
    code: "geoapify_http_error",
    classification: options.classification,
  });
}

function _validateResponseStatus(
  options: Readonly<{
    response: Response;
    classification: PostDispatchClassification;
    isCertifiedRefusal?: CertifiedRefusalPredicate;
  }>,
): 200 | 202 {
  const { response, classification } = options;
  const metadata = _readResponseStatusMetadata(response);
  if (metadata === undefined) {
    cancelGeoapifyResponseBody(response);
    throw createGeocodeBatchProviderError({
      code: "geoapify_network_error",
      classification,
    });
  }
  if (metadata.isRedirect) {
    cancelGeoapifyResponseBody(response);
    throw createGeocodeBatchProviderError({
      code: "geoapify_redirect",
      classification,
    });
  }
  if (metadata.status === 200 || metadata.status === 202) {
    return metadata.status;
  }
  cancelGeoapifyResponseBody(response);
  throw _makeNonOkStatusError({
    status: metadata.status,
    classification,
    isCertifiedRefusal: options.isCertifiedRefusal,
  });
}

async function _fetchValidatedResponse(
  options: Readonly<{
    request: Readonly<ExecuteGeoapifyBatchRequestOptions>;
    deadline: BatchRequestDeadline;
  }>,
): Promise<{ response: Response; status: 200 | 202 }> {
  const { request, deadline } = options;
  if (deadline.isExpiredOrAborted()) {
    throw makeGeoapifyFailureFromAbortCause({
      abortCause: deadline.getAbortCause() ?? "aborted",
      classification: request.postDispatchClassification,
    });
  }
  const response = await _awaitFetchResponse({ request, deadline });
  if (response === undefined) {
    throw makeGeoapifyFailureFromAbortCause({
      abortCause: deadline.getAbortCause(),
      classification: request.postDispatchClassification,
    });
  }
  if (deadline.isExpiredOrAborted()) {
    cancelGeoapifyResponseBody(response);
    throw makeGeoapifyFailureFromAbortCause({
      abortCause: deadline.getAbortCause() ?? "aborted",
      classification: request.postDispatchClassification,
    });
  }
  const status = _validateResponseStatus({
    response,
    classification: request.postDispatchClassification,
    isCertifiedRefusal: request.isCertifiedRefusal,
  });
  return { response, status };
}

function _parseJsonBody(
  options: Readonly<{
    bodyText: string;
    classification: PostDispatchClassification;
  }>,
): unknown {
  try {
    return JSON.parse(options.bodyText) as unknown;
  } catch {
    throw createGeocodeBatchProviderError({
      code: "geoapify_invalid_response",
      classification: options.classification,
    });
  }
}

/**
 * Executes one Geoapify batch HTTP request and parses its JSON body under a
 * single shared deadline covering both fetch and body reading.
 *
 * Called exclusively by `createGeoapifyBatchProvider` so submit and read calls
 * share abort racing, stream cancellation, redirect rejection, and sanitized
 * error mapping.
 */
export async function executeGeoapifyBatchRequest(
  options: Readonly<ExecuteGeoapifyBatchRequestOptions>,
): Promise<{ status: 200 | 202; body: unknown }> {
  const deadline = _createDeadline({
    requestTimeoutMs: options.requestTimeoutMs,
    callerSignal: options.callerSignal,
  });
  try {
    const { response, status } = await _fetchValidatedResponse({
      request: options,
      deadline,
    });
    const bodyText = await readGeoapifyResponseText({
      response,
      deadline,
      classification: options.postDispatchClassification,
      maxResponseBytes: options.maxResponseBytes,
    });
    return {
      status,
      body: _parseJsonBody({
        bodyText,
        classification: options.postDispatchClassification,
      }),
    };
  } finally {
    deadline.cleanup();
  }
}
