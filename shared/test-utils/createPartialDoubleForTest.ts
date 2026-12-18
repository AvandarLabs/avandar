/**
 * Builds a test double that implements only the members a test reads and types
 * it as the full `TTarget`. Test-only: the single assertion is the whole
 * purpose, and the name says why it is called. Use it for fakes of large
 * types, such as clients, plugin manifests, and framework objects, where a
 * complete fixture would mean inventing fields the test never touches. Do not
 * use it in production code.
 */
export function createPartialDoubleForTest<TTarget>(
  partialDouble: unknown,
): TTarget {
  return partialDouble as TTarget;
}
