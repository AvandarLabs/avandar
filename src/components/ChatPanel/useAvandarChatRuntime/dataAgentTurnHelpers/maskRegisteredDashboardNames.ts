import {
  NUMERIC_DASHBOARD_REF_TOKENS,
  RESERVED_DASHBOARD_TOKENS,
} from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";

/** A name occurrence with its alias, or a protected reference without one. */
type MaskSpan = { start: number; end: number; alias?: string };
/** A run of text whose spans overlap one another, directly or in a chain. */
type MaskCluster = { start: number; end: number; spans: MaskSpan[] };

/** The markers and numbered references that names must not rewrite. */
function _getProtectedSpans(text: string): MaskSpan[] {
  return [RESERVED_DASHBOARD_TOKENS, NUMERIC_DASHBOARD_REF_TOKENS].flatMap(
    (tokens) => {
      return [...text.matchAll(tokens)].map((match) => {
        return { start: match.index, end: match.index + match[0].length };
      });
    },
  );
}

/** Every occurrence of a name, including ones that overlap each other. */
function _getNameSpans(options: {
  text: string;
  rawName: string;
  alias: string;
}): MaskSpan[] {
  const { text, rawName, alias } = options;
  const spans: MaskSpan[] = [];
  // An empty name occurs at every position, so the walk would never end.
  let start = rawName ? text.indexOf(rawName) : -1;
  while (start !== -1) {
    spans.push({ start, end: start + rawName.length, alias });
    start = text.indexOf(rawName, start + 1);
  }
  return spans;
}

/** Spans grouped by overlap, in text order. Touching spans stay separate. */
function _getClusters(spans: readonly MaskSpan[]): MaskCluster[] {
  const clusters: MaskCluster[] = [];
  spans
    .toSorted((left, right) => {
      return left.start - right.start;
    })
    .forEach((span) => {
      const cluster = clusters.at(-1);
      if (cluster && span.start < cluster.end) {
        cluster.end = Math.max(cluster.end, span.end);
        cluster.spans.push(span);
      } else {
        clusters.push({ start: span.start, end: span.end, spans: [span] });
      }
    });
  return clusters;
}

/** What a cluster reads as once masked: itself, one alias, or inert text. */
function _maskCluster(options: { text: string; cluster: MaskCluster }): string {
  const { text, cluster } = options;
  const protectedLength = cluster.spans.reduce((length, span) => {
    return span.alias === undefined ? length + span.end - span.start : length;
  }, 0);
  // Protected references never overlap each other, so when they fill the
  // cluster, any name in it is only part of a reference's own text.
  if (protectedLength === cluster.end - cluster.start) {
    return text.slice(cluster.start, cluster.end);
  }
  // Protected spans have no alias, so one shared alias also means that no
  // name here crosses a protected reference.
  const [alias, ...otherAliases] = new Set(
    cluster.spans.map((span) => {
      return span.alias;
    }),
  );
  return alias !== undefined && otherAliases.length === 0
    ? alias
    : "[dashboard]";
}

/**
 * Conceals registered dashboard names for `_createAliasTextMasker`. A name
 * reads as its scoped alias, and markers and numbered references in the text
 * keep their exact wording. Text where names of different dashboards overlap,
 * or where a name crosses a reference, becomes one inert dashboard marker.
 */
export function maskRegisteredDashboardNames(
  options: Readonly<{
    text: string;
    entries: ReadonlyArray<readonly [rawName: string, alias: string]>;
  }>,
): string {
  const { text, entries } = options;
  const clusters = _getClusters([
    ..._getProtectedSpans(text),
    ...entries.flatMap(([rawName, alias]) => {
      return _getNameSpans({ text, rawName, alias });
    }),
  ]);
  // All offsets refer to the original text, so inserted references stay inert.
  let offset = 0;
  const masked = clusters.map((cluster) => {
    const before = text.slice(offset, cluster.start);
    offset = cluster.end;
    return `${before}${_maskCluster({ text, cluster })}`;
  });
  return `${masked.join("")}${text.slice(offset)}`;
}
