import { RESERVED_DASHBOARD_TOKENS } from "@/lib/agent/dataAgent/pagePrivacy/hideEarlierPlaceholders/hideEarlierPlaceholders";

type TextSpan = { start: number; end: number };
type ReplacementSpan = TextSpan & { replacement: string };
type MaskOptions = {
  text: string;
  entries: ReadonlyArray<readonly [rawName: string, alias: string]>;
};

function _overlaps({
  left,
  right,
}: {
  left: TextSpan;
  right: TextSpan;
}): boolean {
  return left.start < right.end && right.start < left.end;
}

function _getNameSpans(options: {
  text: string;
  rawName: string;
}): readonly TextSpan[] {
  const { text, rawName } = options;
  let offset = 0;
  return text
    .split(rawName)
    .slice(0, -1)
    .map((part) => {
      const start = offset + part.length;
      offset = start + rawName.length;
      return { start, end: offset };
    });
}

type GetNameReplacementsOptions = {
  text: string;
  rawName: string;
  alias: string;
  reserved: readonly TextSpan[];
  replacements: readonly ReplacementSpan[];
};

function _getNameReplacements(
  options: GetNameReplacementsOptions,
): readonly ReplacementSpan[] {
  const { text, rawName, alias, reserved, replacements } = options;
  if (!rawName) {
    return [];
  }
  return _getNameSpans({ text, rawName })
    .filter((span) => {
      return !replacements.some((replacement) => {
        return _overlaps({ left: span, right: replacement });
      });
    })
    .map((span) => {
      const overlapsReserved = reserved.some((token) => {
        return _overlaps({ left: span, right: token });
      });
      return { ...span, replacement: overlapsReserved ? "[dashboard]" : alias };
    });
}

function _getReplacementSpans(
  options: MaskOptions & { reserved: readonly TextSpan[] },
): ReplacementSpan[] {
  const { text, entries, reserved } = options;
  const longestFirst = [...entries].sort((left, right) => {
    return right[0].length - left[0].length;
  });
  return longestFirst.reduce<ReplacementSpan[]>(
    (replacements, [rawName, alias]) => {
      return [
        ...replacements,
        ..._getNameReplacements({
          text,
          rawName,
          alias,
          reserved,
          replacements,
        }),
      ];
    },
    [],
  );
}

/**
 * Conceals registered dashboard names for `_createAliasTextMasker`, replacing
 * whole occurrences overlapping reserved references with an inert dashboard
 * marker. Ordinary occurrences retain their scoped aliases.
 */
export function maskRegisteredDashboardNames(options: MaskOptions): string {
  const { text } = options;
  const reserved = [...text.matchAll(RESERVED_DASHBOARD_TOKENS)].map(
    (match) => {
      return { start: match.index, end: match.index + match[0].length };
    },
  );
  const replacements = _getReplacementSpans({ ...options, reserved }).sort(
    (left, right) => {
      return left.start - right.start;
    },
  );
  // All offsets refer to the original text, so inserted references stay inert.
  let offset = 0;
  const result = replacements.reduce((masked, span) => {
    const nextMasked = `${masked}${text.slice(offset, span.start)}${span.replacement}`;
    offset = span.end;
    return nextMasked;
  }, "");
  return `${result}${text.slice(offset)}`;
}
