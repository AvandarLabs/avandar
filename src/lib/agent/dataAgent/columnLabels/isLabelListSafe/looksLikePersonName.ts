import {
  CHINESE_FULL_NAME_PATTERN,
  CHINESE_GIVEN_NAMES,
  GIVEN_NAMES,
  NAME_CONNECTORS,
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
 * Whether the label is 2 to 5 capitalized words, with only name connectors
 * between them and no ordinary status or category word among them.
 */
function _isCapitalizedName(label: string): boolean {
  const words = label.split(/[\s,]+/u).filter((word) => {
    return word !== "";
  });
  const hasOrdinaryWord = words.some((word) => {
    return ORDINARY_LABEL_WORDS.has(_toPlainWord(word));
  });
  const capitalized = words.filter((word) => {
    return CAPITALIZED_WORD_PATTERN.test(word);
  });
  const isOnlyNameWords = words.every((word) => {
    return CAPITALIZED_WORD_PATTERN.test(word) || NAME_CONNECTORS.has(word);
  });
  return (
    !hasOrdinaryWord &&
    isOnlyNameWords &&
    capitalized.length >= NAME_WORD_COUNT.min &&
    capitalized.length <= NAME_WORD_COUNT.max
  );
}

/**
 * Whether a label may be a person's name: it holds a common given name, or
 * is written like a full name (`Rosa Quispe`, `J. Mamani de la Cruz`). It
 * errs toward yes, so a place such as `San Martín` counts too. Called by
 * `isLabelListSafe`.
 */
export function looksLikePersonName(label: string): boolean {
  const matchingLabel = label.normalize("NFC");
  const hasGivenName = getColumnNameWords(matchingLabel).some((word) => {
    return GIVEN_NAMES.has(word) || CHINESE_GIVEN_NAMES.includes(word);
  });
  return (
    hasGivenName ||
    CHINESE_FULL_NAME_PATTERN.test(matchingLabel.trim()) ||
    _isCapitalizedName(matchingLabel)
  );
}
