/** Whether a workbook skip count is valid for persistence. */
export function isValidXlsxRowsToSkip(value: number | undefined): boolean {
  return (
    value === undefined ||
    (Number.isSafeInteger(value) && value >= 0 && value <= 1048576)
  );
}

/** Normalizes parse input to a nonnegative worksheet row count. */
export function normalizeXlsxRowsToSkip(value: number | undefined): number {
  return isValidXlsxRowsToSkip(value) ? (value ?? 0) : 0;
}
