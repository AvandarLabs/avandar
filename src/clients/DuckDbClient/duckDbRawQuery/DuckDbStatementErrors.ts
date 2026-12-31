import { z } from "zod";

const failedStatements = new WeakMap<Error, { sql: string; message: string }>();

/**
 * Lets `AdvancedSql` read native diagnostics recorded by `runDuckDbRawQuery`
 * for the exact statement its author is editing. The original error stays
 * intact for logging and other error handlers.
 */
export const DuckDbStatementErrors = {
  /** Records a structured failure from the native statement execution only. */
  record: (error: unknown, sql: string): void => {
    if (!(error instanceof Error) || error.name !== "Error") {
      return;
    }
    try {
      // These native codes describe the statement or its expressions. IO,
      // internal and unknown failures retain the translated UI fallback.
      const diagnostic = z
        .object({
          exception_type: z.enum([
            "Parser",
            "Binder",
            "Catalog",
            "Conversion",
            "Out of Range",
          ]),
          exception_message: z.string().min(1),
        })
        .safeParse(JSON.parse(error.message));
      if (diagnostic.success) {
        failedStatements.set(error, {
          sql,
          message: `${diagnostic.data.exception_type} Error: ${diagnostic.data.exception_message}`,
        });
      }
    } catch {
      // Plain worker/transport errors carry no native diagnostic envelope.
    }
  },
  /**
   * Reads a diagnostic only when the executed text exactly matches the field.
   */
  getMessage: (error: unknown, sql: string): string | undefined => {
    const failure =
      error instanceof Error ? failedStatements.get(error) : undefined;
    return failure?.sql === sql ? failure.message : undefined;
  },
};
