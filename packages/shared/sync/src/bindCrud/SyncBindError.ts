import type {
  SyncBindErrorCode,
  SyncBindErrorOptions,
} from "@sync/src/bindCrud/bindCrud.types.ts";

/** Typed `bindCrud` error for validation, protocol, or commit failures. */
export class SyncBindError extends Error {
  readonly code: SyncBindErrorCode;
  readonly operationId: string | undefined;
  readonly table: string | undefined;

  constructor(options: Readonly<SyncBindErrorOptions>) {
    super(options.message, { cause: options.cause });
    this.name = "SyncBindError";
    this.code = options.code;
    this.operationId = options.operationId;
    this.table = options.table;
  }
}
