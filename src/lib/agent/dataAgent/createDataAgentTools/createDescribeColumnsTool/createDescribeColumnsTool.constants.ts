/**
 * Safe fallback text for `createDescribeColumnsTool` read failures and
 * `hideWithdrawnLabels` results whose saved description cannot be verified.
 */
export const DETAILS_UNAVAILABLE_TEXT =
  "Column details are not available right now. Carry on without them: use lookup_values for a value the user named, or ask_user.";

/** Exact recovery text `createDescribeColumnsTool` can send to the model. */
export const DESCRIBE_VALIDATION_TEXT = {
  /** Directs the model to a listed alias when the table is unknown. */
  unknownAlias: `Unknown table alias. Use an exact table alias listed under DATASETS.`,
  /** Directs the model to exact column names when a name is missing. */
  unknownColumn: `Unknown column name. Use the exact column names listed under DATASETS.`,
} as const;
