function _sortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(_sortValue);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, child]) => {
          return child !== undefined;
        })
        .sort(([left], [right]) => {
          return left < right ? -1 : left > right ? 1 : 0;
        })
        .map(([key, child]) => {
          return [key, _sortValue(child)];
        }),
    );
  }
  return value;
}
function _makeCanonicalJsonFromValue(value: unknown): string {
  return JSON.stringify(_sortValue(value));
}

function _cyrb53({
  text,
  seed,
}: Readonly<{
  text: string;
  seed: number;
}>): number {
  let accumulatedFirst = 0xdeadbeef ^ seed;
  let accumulatedSecond = 0x41c6ce57 ^ seed;
  /* oxlint-disable-next-line avandar/collection-loops --
     A theme is a long text: an array of its characters costs more than the
     hash does. */
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    accumulatedFirst = Math.imul(accumulatedFirst ^ code, 2654435761);
    accumulatedSecond = Math.imul(accumulatedSecond ^ code, 1597334677);
  }
  const mixedFirst =
    Math.imul(accumulatedFirst ^ (accumulatedFirst >>> 16), 2246822507) ^
    Math.imul(accumulatedSecond ^ (accumulatedSecond >>> 13), 3266489909);
  const mixedSecond =
    Math.imul(accumulatedSecond ^ (accumulatedSecond >>> 16), 2246822507) ^
    Math.imul(mixedFirst ^ (mixedFirst >>> 13), 3266489909);
  return 4294967296 * (2097151 & mixedSecond) + (mixedFirst >>> 0);
}

function _fromContent(content: unknown): string {
  const text = _makeCanonicalJsonFromValue(content);
  return [
    _cyrb53({
      text,
      seed: 1,
    }),
    _cyrb53({
      text,
      seed: 2,
    }),
  ]
    .map((part) => {
      return part.toString(16).padStart(14, "0");
    })
    .join("");
}

function _fromTypographyDependencies(dependencies: unknown): string {
  return _fromContent({ schemaVersion: 1, typography: dependencies });
}

/**
 * Hashes canonical theme content for change detection and render provenance.
 */
export const VideoThemeHashes = {
  /**
   * JSON with object keys sorted at every depth and undefined values dropped,
   * so equal content always serializes the same way.
   */
  makeCanonicalJsonFromValue: _makeCanonicalJsonFromValue,
  /**
   * A synchronous content hash of resolved theme content, stable under key
   * order. The live player acknowledges a theme by this hash and exports
   * record it, so a preview and its MP4 can be matched. Not a security hash.
   */
  fromContent: _fromContent,
  /**
   * A synchronous signature over canonical typography dependency manifests,
   * versioned so manifest schema changes invalidate signatures cleanly.
   */
  fromTypographyDependencies: _fromTypographyDependencies,
};
