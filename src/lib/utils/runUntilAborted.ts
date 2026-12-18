/**
 * Runs `operation`, or rejects with the signal's reason as soon as it
 * aborts. An operation already started is left to settle on its own.
 */
export async function runUntilAborted<Result>(
  options: Readonly<{
    signal: AbortSignal | undefined;
    operation: () => Promise<Result>;
  }>,
): Promise<Result> {
  const { signal, operation } = options;
  if (!signal) {
    return operation();
  }
  signal.throwIfAborted();
  const stopped = Promise.withResolvers<never>();
  const onAbort = (): void => {
    stopped.reject(signal.reason);
  };
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    const started = (async () => {
      return operation();
    })();
    const result = await Promise.race([started, stopped.promise]);
    signal.throwIfAborted();
    return result;
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}
