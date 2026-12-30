const failedStatements = new WeakMap<Error, string>();

/**
 * Identifies engine diagnostics for the statement an author is editing.
 * Keeping the original exception preserves error handling for other callers.
 */
export const DuckDbStatementErrors = {
  record(error: unknown, sql: string): void {
    if (error instanceof Error) failedStatements.set(error, sql);
  },
  getMessage(error: unknown, sql: string): string | undefined {
    return error instanceof Error && failedStatements.get(error) === sql ? error.message : undefined;
  },
};
