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
/**
 * JSON with object keys sorted at every depth and undefined values dropped,
 * so equal content always serializes the same way. Use it before hashing or
 * comparing theme content.
 */
function _makeCanonicalJsonFromValue(value: unknown): string {
  return JSON.stringify(_sortValue(value));
}
/** cyrb53: a fast, well-distributed 53-bit string hash. */
function _cyrb53({
  text,
  seed,
}: Readonly<{
  text: string;
  seed: number;
}>): number {
  const [accumulatedFirst, accumulatedSecond] = Array.from(
    { length: text.length },
    (_, index) => {
      return text.charCodeAt(index);
    },
  ).reduce<[number, number]>(
    ([currentFirst, currentSecond], code) => {
      return [
        Math.imul(currentFirst ^ code, 2654435761),
        Math.imul(currentSecond ^ code, 1597334677),
      ];
    },
    [0xdeadbeef ^ seed, 0x41c6ce57 ^ seed],
  );
  const mixedFirst =
    Math.imul(accumulatedFirst ^ (accumulatedFirst >>> 16), 2246822507) ^
    Math.imul(accumulatedSecond ^ (accumulatedSecond >>> 13), 3266489909);
  const mixedSecond =
    Math.imul(accumulatedSecond ^ (accumulatedSecond >>> 16), 2246822507) ^
    Math.imul(accumulatedFirst ^ (accumulatedFirst >>> 13), 3266489909);
  return 4294967296 * (2097151 & mixedSecond) + (mixedFirst >>> 0);
}
/**
 * A synchronous content hash of resolved theme content, stable under key
 * order. The live player acknowledges a theme by this hash and exports
 * record it, so a preview and its MP4 can be matched. It is not a security
 * hash.
 */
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
/**
 * A synchronous signature over canonical typography dependencies, wrapped with
 * an explicit schema version so format changes invalidate signatures cleanly.
 */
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
   * order.
   */
  fromContent: _fromContent,
  /**
   * A synchronous signature over canonical typography dependency manifests.
   */
  fromTypographyDependencies: _fromTypographyDependencies,
};
