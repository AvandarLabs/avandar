/** Stable codes thrown by local stores so callers never parse messages. */
export type LocalStoreErrorCode =
  /** Nobody is signed in, so there is nobody the record could belong to. */
  | "no_person"
  /** The record or the scope names somebody other than the store's person. */
  | "wrong_person"
  /** The scope names a workspace that has no storage on this computer. */
  | "unknown_workspace"
  /** The value holds bytes, which a store of records does not keep. */
  | "bytes_refused"
  /** A new record uses the key of a record that already exists. */
  | "already_exists"
  /** The store does not keep records of this kind. */
  | "unknown_record_type"
  /** The store cannot do what the caller asked for. */
  | "unsupported_operation";

/**
 * Raised when a local store refuses a call. Branch on `code`, for example to
 * tell a refused write from storage that failed. The message never contains
 * record content.
 */
export class LocalStoreError extends Error {
  readonly code: LocalStoreErrorCode;

  constructor(
    options: Readonly<{ code: LocalStoreErrorCode; message: string }>,
  ) {
    super(options.message);
    this.name = "LocalStoreError";
    this.code = options.code;
  }
}
