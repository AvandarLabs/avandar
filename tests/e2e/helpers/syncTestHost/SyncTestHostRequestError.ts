import type { SyncTestHostRequestErrorOptions } from "./syncTestHost.types";

/** Structured error thrown by `sync-test-host` HTTP requests. */
export class SyncTestHostRequestError extends Error {
  readonly code: string;
  readonly status: number | undefined;
  readonly operationId: string | undefined;

  constructor(options: Readonly<SyncTestHostRequestErrorOptions>) {
    super(options.message, { cause: options.cause });
    this.name = "SyncTestHostRequestError";
    this.code = options.code;
    this.status = options.status;
    this.operationId = options.operationId;
  }
}
