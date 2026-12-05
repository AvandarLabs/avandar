/** Why a build could not write a copy of a source it could read. */
export type ParquetCopyErrorCode = "source-empty" | "source-changed";

/** A build that read its source but could not write a copy of it. */
export class ParquetCopyError extends Error {
  readonly code: ParquetCopyErrorCode;

  constructor(code: ParquetCopyErrorCode) {
    super(
      code === "source-empty"
        ? "The source has no rows to copy"
        : "The source changed while it was being copied",
    );
    this.name = "ParquetCopyError";
    this.code = code;
  }
}
