/** Test fixture: a `reads` export that is not a list of dotted paths. */
export const reads = ["name", "not a path"];

/** Invalid reads available to fixtures callers. */
export function invalidReads(): unknown {
  return undefined;
}
