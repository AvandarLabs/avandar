/** Supabase RPC result shape used by job-store calls and their fakes. */
export type JobStoreRpcResponse = {
  data: unknown;
  error: Readonly<{ code?: string }> | null;
};

type AbortCauseRecord = {
  current: "timeout" | "aborted" | undefined;
};

type AbortSignalContext = {
  effectiveSignal: AbortSignal;
  callerSignal?: AbortSignal;
  abortCause: AbortCauseRecord;
  cleanup: () => void;
};

function _didTimeoutAbort(options: Readonly<AbortSignalContext>): boolean {
  return options.abortCause.current === "timeout";
}

function _recordAbortCause(
  options: Readonly<{
    abortCause: AbortCauseRecord;
    cause: "timeout" | "aborted";
  }>,
): void {
  options.abortCause.current ??= options.cause;
}

function _buildAbortSignalContext(
  options: Readonly<{ rpcTimeoutMs: number; callerSignal?: AbortSignal }>,
): AbortSignalContext {
  if (options.callerSignal?.aborted) {
    return {
      effectiveSignal: options.callerSignal,
      callerSignal: options.callerSignal,
      abortCause: { current: "aborted" },
      cleanup: () => {},
    };
  }
  const timeoutSignal = AbortSignal.timeout(options.rpcTimeoutMs);
  const abortCause: AbortCauseRecord = { current: undefined };
  // Latch the first abort now. AbortSignal.any().reason can report a later
  // abort if nothing read that reason when the first signal aborted.
  const onTimeout = () => {
    _recordAbortCause({ abortCause, cause: "timeout" });
  };
  const onCallerAbort = () => {
    _recordAbortCause({ abortCause, cause: "aborted" });
  };
  timeoutSignal.addEventListener("abort", onTimeout, { once: true });
  options.callerSignal?.addEventListener("abort", onCallerAbort, {
    once: true,
  });
  return {
    effectiveSignal:
      options.callerSignal === undefined
        ? timeoutSignal
        : AbortSignal.any([timeoutSignal, options.callerSignal]),
    callerSignal: options.callerSignal,
    abortCause,
    cleanup: () => {
      timeoutSignal.removeEventListener("abort", onTimeout);
      options.callerSignal?.removeEventListener("abort", onCallerAbort);
    },
  };
}

function _getResponseErrorCode(
  options: Readonly<AbortSignalContext & { errorCode?: string }>,
): string {
  return _didTimeoutAbort(options)
    ? "timeout"
    : options.abortCause.current === "aborted" || options.callerSignal?.aborted
      ? "aborted"
      : options.errorCode?.trim() || "unknown";
}

function _getThrownErrorCode(
  options: Readonly<AbortSignalContext & { error: unknown }>,
): string {
  if (_didTimeoutAbort(options)) {
    return "timeout";
  }
  if (
    options.abortCause.current === "aborted" ||
    options.callerSignal?.aborted
  ) {
    return "aborted";
  }
  if (options.error instanceof Error) {
    if (options.error.name === "TimeoutError") {
      return "timeout";
    }
    if (options.error.name === "AbortError") {
      return "aborted";
    }
    if ("code" in options.error && typeof options.error.code === "string") {
      return options.error.code.trim() || "unknown";
    }
  }
  return "unknown";
}

/**
 * Throws when a call failed. The error carries a safe code and a fixed
 * message. Original Postgres or PostgREST messages and details are dropped,
 * since they can echo stored values.
 */
function _throwIfError(
  options: Readonly<{
    error: Readonly<{ code?: string }> | undefined;
    operation: string;
    signalContext: Readonly<AbortSignalContext>;
  }>,
): void {
  if (options.error !== undefined) {
    throw Object.assign(new Error(`${options.operation} failed.`), {
      code: _getResponseErrorCode({
        errorCode: options.error.code,
        ...options.signalContext,
      }),
    });
  }
}

/**
 * Runs one job-store RPC with a timeout and optional caller abort, then
 * returns the response data. Maps timeout, abort, and RPC errors to a safe
 * code and a fixed message.
 *
 * Called by `createSupabaseJobStore` for every `background_jobs__*` call.
 */
export async function executeJobStoreRpc(
  options: Readonly<{
    operation: string;
    rpcTimeoutMs: number;
    callerSignal?: AbortSignal;
    call: (effectiveSignal: AbortSignal) => PromiseLike<JobStoreRpcResponse>;
  }>,
): Promise<unknown> {
  const signalContext = _buildAbortSignalContext({
    rpcTimeoutMs: options.rpcTimeoutMs,
    callerSignal: options.callerSignal,
  });
  let response: JobStoreRpcResponse;
  try {
    response = await options.call(signalContext.effectiveSignal);
  } catch (error) {
    throw Object.assign(new Error(`${options.operation} failed.`), {
      code: _getThrownErrorCode({ error, ...signalContext }),
    });
  } finally {
    signalContext.cleanup();
  }
  _throwIfError({
    error: response.error ?? undefined,
    operation: options.operation,
    signalContext,
  });
  return response.data;
}
