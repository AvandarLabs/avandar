/** Whether a workbook skip count is valid for persistence. */
function isValidXlsxRowsToSkip(value: number | undefined): boolean {
  return (
    value === undefined ||
    (Number.isSafeInteger(value) && value >= 0 && value <= 1048576)
  );
}

/** Normalizes parse input to a nonnegative worksheet row count. */
function makeNormalizedXlsxRowsToSkipFromParseInput(
  value: number | undefined,
): number {
  return isValidXlsxRowsToSkip(value) ? (value ?? 0) : 0;
}

/**
 * Workbook skip-count validation and normalization.
 *
 * Use it wherever a worksheet skip count is read or persisted, for example
 * when a workbook import form stores parse options or a parser starts at the
 * first data row.
 */
export const XlsxRowsToSkip = {
  /** Whether a workbook skip count is valid for persistence. */
  isValidXlsxRowsToSkip,

  /** Normalizes parse input to a nonnegative worksheet row count. */
  makeNormalizedXlsxRowsToSkipFromParseInput,
};
