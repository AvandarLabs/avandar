import {
  CHINESE_FULL_NAME_PATTERN,
  CHINESE_GIVEN_NAMES,
  GIVEN_NAMES,
  NAME_CONNECTORS,
  NAME_TITLES,
  ORDINARY_LABEL_WORDS,
} from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/personNames.constants";
import { getColumnNameWords } from "@/lib/agent/dataAgent/getColumnNameWords/getColumnNameWords";

/** A capitalized word, such as `Pérez` or `O'Brien`, or an initial. */
const CAPITALIZED_WORD_PATTERN =
  /^\p{Lu}(?:[\p{L}'’-]*\p{Ll}[\p{L}'’-]*|\.)?$/u;

const NAME_WORD_COUNT = { min: 2, max: 5 };

function _toPlainWord(word: string): string {
  return getColumnNameWords(word).join("");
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

function _looksLikePersonName(label: string): boolean {
  const hasGivenName = getColumnNameWords(label).some((word) => {
    return GIVEN_NAMES.has(word) || CHINESE_GIVEN_NAMES.includes(word);
  });
  if (
    hasGivenName ||
    CHINESE_FULL_NAME_PATTERN.test(label.trim()) ||
    _isCapitalizedName(label)
  ) {
    return true;
  }

  const mainLabel = label.split(/[,([{]|\s+\p{Pd}\s+/u, 1)[0];
  if (
    mainLabel !== undefined &&
    mainLabel !== label &&
    _looksLikePersonName(mainLabel)
  ) {
    return true;
  }

  const joinedLabels = label.split(/[&/;]/u);
  return joinedLabels.length > 1 && joinedLabels.every(_looksLikePersonName);
}

/**
 * Whether a label may be a person's name: it holds a common given name, or
 * is written like a full name (`Rosa Quispe`, `J. Mamani de la Cruz`). It
 * errs toward yes, so a place such as `San Martín` counts too. Called by
 * `isLabelListSafe`.
 */
export function looksLikePersonName(label: string): boolean {
  return _looksLikePersonName(label.normalize("NFC"));
}
