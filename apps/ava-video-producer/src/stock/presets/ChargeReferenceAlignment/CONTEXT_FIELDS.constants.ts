/** Matched billing context fields and their authored display labels. */
export const CONTEXT_FIELDS = [
  ["procedureCode", "procedure"],
  ["providerKey", "provider"],
  ["payerKey", "payer"],
  ["periodLabel", "period"],
  ["quantity", "quantity"],
] as const;

/** A field that has to be the same before amounts may be compared. */
export type ContextField = (typeof CONTEXT_FIELDS)[number][0];
