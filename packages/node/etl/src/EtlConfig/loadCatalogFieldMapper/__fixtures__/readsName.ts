/** Test fixture: the record's `name`, declaring that it consumes it. */
export const reads = ["name"];

/** Reads name available to fixtures callers. */
export function readsName(record: unknown): unknown {
  return (record as { name?: unknown }).name;
}
