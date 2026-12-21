/**
 * Describes an error for a log line without its message, which can repeat
 * row data such as an address. Keeps the error's name and, when it has one,
 * its string `code` (a Postgres or PostgREST error code).
 */
export function describeErrorForLog(
  error: unknown,
): Readonly<Record<string, string>> {
  if (!(error instanceof Error)) {
    return { errorName: typeof error };
  }
  const errorCode =
    "code" in error && typeof error.code === "string" ? error.code : undefined;
  return errorCode === undefined ?
      { errorName: error.name }
    : { errorName: error.name, errorCode };
}
