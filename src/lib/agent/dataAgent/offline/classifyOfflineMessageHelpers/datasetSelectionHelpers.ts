import { isNotEmpty } from "@avandar/utils";
import { quoteBlockText } from "$/agent/pageContext/agentBlockText";

/** Optional leading assent/politeness on a bare dataset selection reply. */
const SELECTION_LEADING_ASSENT_PATTERN =
  /^(?:(?:yes|yeah|yep|sure|ok|okay|please|s[ií]|claro|vale|dale|por\s+favor)[,\s]+)+/iu;

/** Optional trailing politeness on a bare dataset selection reply. */
const SELECTION_TRAILING_POLITENESS_PATTERN =
  /(?:[,\s]+(?:please|por\s+favor))+$/iu;

/** Bounded English/Spanish verb/preposition prefix on a dataset choice. */
const SELECTION_VERB_PREFIX_PATTERN =
  /^(?:use|pick|choose|select|for|from|with|usa|usar|elige|elegir|escoge|escoger|selecciona|seleccionar|con|de|para)\s+/iu;

/** Optional leading article on a dataset choice (never forced over names). */
const SELECTION_ARTICLE_PREFIX_PATTERN =
  /^(?:the|el|la|los|las)(?:\s+de)?\s+/iu;

/** Optional leading dataset noun on a dataset choice. */
const SELECTION_NOUN_PREFIX_PATTERN =
  /^(?:dataset(?:\s+de)?|conjunto\s+de\s+datos(?:\s+de)?)\s+/iu;

/** Optional trailing noun on a bounded dataset selection reply. */
const SELECTION_WRAPPER_SUFFIX_PATTERN = /\s+(?:dataset|one)$/iu;

function _normalizeDatasetLabel(value: string): string {
  return value
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
}

function _addStrippedBoundary(options: {
  candidates: Set<string>;
  pattern: RegExp;
}): void {
  [...options.candidates].forEach((value) => {
    const stripped = value.replace(options.pattern, "").trim();
    if (stripped) {
      options.candidates.add(stripped);
    }
  });
}

/**
 * The names a reply such as "yes, use the clinics dataset" may be choosing.
 * Called by `isOfflineMapFollowUp`.
 */
export function getDatasetSelectionCandidates(text: string): string[] {
  const trimmed = text.trim();
  const unpunctuated = trimmed.replace(/[!.,\s]+$/g, "");
  const candidates = new Set<string>(
    [trimmed, unpunctuated].filter(isNotEmpty),
  );
  [
    SELECTION_LEADING_ASSENT_PATTERN,
    SELECTION_TRAILING_POLITENESS_PATTERN,
    SELECTION_VERB_PREFIX_PATTERN,
    SELECTION_ARTICLE_PREFIX_PATTERN,
    SELECTION_NOUN_PREFIX_PATTERN,
    SELECTION_WRAPPER_SUFFIX_PATTERN,
  ].forEach((pattern) => {
    _addStrippedBoundary({ candidates, pattern });
  });
  return [...candidates];
}

/** True when a candidate is a mention chip of one of the datasets. */
export function matchesDatasetMention(
  options: Readonly<{
    candidates: readonly string[];
    datasetNames: readonly string[];
  }>,
): boolean {
  const mentionTokens = new Set(
    options.datasetNames.map((name) => {
      return `@${quoteBlockText(name)}`;
    }),
  );
  return options.candidates.some((candidate) => {
    return mentionTokens.has(candidate);
  });
}

/** True when a candidate is a dataset's name, with or without extension. */
export function matchesDatasetNameOrStem(
  options: Readonly<{
    candidates: readonly string[];
    datasetNames: readonly string[];
  }>,
): boolean {
  const normalizedCandidates = new Set<string>(
    options.candidates.map(_normalizeDatasetLabel).filter(isNotEmpty),
  );
  return options.datasetNames.some((name) => {
    const normalizedName = _normalizeDatasetLabel(name);
    const normalizedStem = _normalizeDatasetLabel(
      name.replace(/\.[a-z0-9]+$/i, ""),
    );
    return (
      normalizedCandidates.has(normalizedName) ||
      (normalizedStem.length > 2 && normalizedCandidates.has(normalizedStem))
    );
  });
}
