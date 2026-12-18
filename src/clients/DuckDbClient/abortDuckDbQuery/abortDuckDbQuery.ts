import { Logger } from "@/utils/Logger";

type CancellableDuckDbConnection = {
  cancelSent: () => Promise<unknown>;
};

/**
 * Cancels a pending DuckDB query on abort. The cleanup waits for the cancel
 * request before the caller closes or reuses the connection.
 */
export function abortDuckDbQuery(options: {
  signal: AbortSignal;
  connection: CancellableDuckDbConnection;
}): () => Promise<void> {
  options.signal.throwIfAborted();
  let cancellation: Promise<unknown> | undefined;
  const onAbort = (): void => {
    cancellation = options.connection.cancelSent().catch((error: unknown) => {
      Logger.error(error, { msg: "Failed to cancel DuckDB query" });
    });
  };
  options.signal.addEventListener("abort", onAbort, { once: true });
  return async () => {
    options.signal.removeEventListener("abort", onAbort);
    await cancellation;
  };
}
