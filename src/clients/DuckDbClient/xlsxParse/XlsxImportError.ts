/** Why a workbook could not be imported, stable enough to choose copy from. */
export type XlsxImportErrorCode =
  | "columns-changed"
  | "file-too-large"
  | "legacy-xls"
  | "no-data-rows"
  | "not-a-workbook"
  | "reader-unavailable"
  | "sheet-missing"
  | "table-too-large";

/**
 * A workbook import failure whose cause is known.
 *
 * `getXlsxImportErrorCopy` turns `code` into the text a person sees. The
 * message is for the logs only.
 */
export class XlsxImportError extends Error {
  readonly code: XlsxImportErrorCode;

  constructor(
    options: Readonly<{ code: XlsxImportErrorCode; cause?: unknown }>,
  ) {
    super(`XLSX import failed: ${options.code}`, { cause: options.cause });
    this.name = "XlsxImportError";
    this.code = options.code;
  }
}
