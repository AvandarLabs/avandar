import {
  CHINESE_FULL_NAME_PATTERN,
  CHINESE_GIVEN_NAMES,
  GIVEN_NAMES,
  NAME_CONNECTORS,
  NAME_TITLES,
  ORDINARY_LABEL_WORDS,
} from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/personNames.constants";
import { makeWordsFromColumnName } from "@/lib/agent/dataAgent/makeWordsFromColumnName/makeWordsFromColumnName";

/** A capitalized word, such as `Pérez` or `O'Brien`, or an initial. */
const CAPITALIZED_WORD_PATTERN =
  /^\p{Lu}(?:[\p{L}'’-]*\p{Ll}[\p{L}'’-]*|\.)?$/u;

/** One leading dotted word or abbreviation, such as `Abg.` or `T.S.`. */
const LEADING_DOTTED_WORD_PATTERN = /^\s*(?:\p{L}+\.)+\s+/u;

/** A comma, opening bracket, or dash surrounded by whitespace. */
const ANNOTATION_START_PATTERN = /[,([{]|(?<=\s)\p{Pd}(?=\s)/gu;

const NAME_WORD_COUNT = { min: 2, max: 5 };

function _toPlainWord(word: string): string {
  return makeWordsFromColumnName(word).join("");
}

/**
 * Whether the label has 2 to 5 capitalized words, or a known title and at
 * least one capitalized word, with name connectors but no category words.
 */
function _isCapitalizedName(label: string): boolean {
  const words = label.split(/[\s,]+/u).filter((word) => {
    return word !== "";
  });
  const title = words[0]?.toLowerCase().replace(/\.$/u, "");
  const hasTitle = title !== undefined && NAME_TITLES.has(title);
  const nameWords = hasTitle ? words.slice(1) : words;
  const hasOrdinaryWord = nameWords.some((word) => {
    return ORDINARY_LABEL_WORDS.has(_toPlainWord(word));
  });
  const capitalized = nameWords.filter((word) => {
    return CAPITALIZED_WORD_PATTERN.test(word);
  });
  const isOnlyNameWords = nameWords.every((word) => {
    return CAPITALIZED_WORD_PATTERN.test(word) || NAME_CONNECTORS.has(word);
  });
  return (
    !hasOrdinaryWord &&
    isOnlyNameWords &&
    (hasTitle
      ? capitalized.length >= 1
      : capitalized.length >= NAME_WORD_COUNT.min &&
        capitalized.length <= NAME_WORD_COUNT.max)
  );
}

function _looksLikePersonName(options: {
  label: string;
  checkLabel: (label: string) => boolean;
}): boolean {
  const { label, checkLabel } = options;
  const hasGivenName = makeWordsFromColumnName(label).some((word) => {
    return GIVEN_NAMES.has(word) || CHINESE_GIVEN_NAMES.includes(word);
  });
  if (
    hasGivenName ||
    CHINESE_FULL_NAME_PATTERN.test(label.trim()) ||
    _isCapitalizedName(label)
  ) {
    return true;
  }

  const withoutTitle = label.replace(LEADING_DOTTED_WORD_PATTERN, "");
  if (withoutTitle !== label && checkLabel(withoutTitle)) {
    return true;
  }

  // Cut at the last mark so a surname-first name keeps its comma. A dash's
  // leading space can still be part of an earlier spaced dash.
  const annotation = [...label.matchAll(ANNOTATION_START_PATTERN)].at(-1);
  if (
    annotation !== undefined &&
    checkLabel(label.slice(0, annotation.index))
  ) {
    return true;
  }

  const joinedLabels = label.split(/[&/;]/u);
  return joinedLabels.length > 1 && joinedLabels.every(checkLabel);
}

/**
 * Whether a label may be a person's name: it holds a common given name, or
 * is written like a full name (`Rosa Quispe`, `J. Mamani de la Cruz`). It
 * errs toward yes, so a place such as `San Martín` counts too. Called by
 * `isLabelListSafe`.
 */
export function looksLikePersonName(label: string): boolean {
  // Title and annotation removal can reach the same substring in either order.
  const results = new Map<string, boolean>();
  const checkLabel = (candidate: string): boolean => {
    const cached = results.get(candidate);
    if (cached !== undefined) {
      return cached;
    }
    const result = _looksLikePersonName({ label: candidate, checkLabel });
    results.set(candidate, result);
    return result;
  };
  return checkLabel(label.normalize("NFC"));
}
