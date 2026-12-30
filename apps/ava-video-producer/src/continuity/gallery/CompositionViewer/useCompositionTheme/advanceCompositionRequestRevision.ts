type RequestRevisionState = {
  triggerKey: string;
  revision: number;
};

/**
 * Advances a strictly monotonic composition request revision whenever the
 * film id, serialized snapshot, appearance options, or retry attempt changes.
 */
export function advanceCompositionRequestRevision(
  options: Readonly<{
    current: Readonly<RequestRevisionState>;
    triggerKey: string;
  }>,
): RequestRevisionState {
  const { current, triggerKey } = options;
  return current.triggerKey === triggerKey
    ? { ...current }
    : { triggerKey, revision: current.revision + 1 };
}
