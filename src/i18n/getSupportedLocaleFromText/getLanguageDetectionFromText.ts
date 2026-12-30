import { objectEntries, propEq } from "@avandar/utils";
import {
  LANGUAGE_WORDS,
  NON_ARABIC_LETTERS,
  SIMPLIFIED_ONLY_CHARACTERS,
  SPELLING_CLUES,
  TRADITIONAL_ONLY_CHARACTERS,
} from "@/i18n/getSupportedLocaleFromText/getSupportedLocaleFromText.constants";
import type { ScoredLanguage } from "@/i18n/getSupportedLocaleFromText/getSupportedLocaleFromText.constants";
import type { SupportedLocale } from "@/i18n/locales";

const LATIN_WORD = /\p{Script=Latin}+/gu;
const ARABIC_LETTER_WORD =
  /(?:(?=\p{L})\p{Script=Arabic})+(?:[\p{M}](?:(?=\p{L})\p{Script=Arabic})*)*/gu;
const HAN_CHAR = /\p{Script=Han}/gu;
const KANA_OR_HANGUL_CHAR =
  /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
const OTHER_SCRIPT_WORD =
  /(?:(?=\p{L})(?!\p{Script=Latin})(?!\p{Script=Arabic})(?!\p{Script=Han})(?!\p{Script=Hiragana})(?!\p{Script=Katakana})(?!\p{Script=Hangul}).)+/gu;
// A short word written as a code ("LA", "ER") or opening a name ("El Paso").
const SHORT_NAME_OR_CODE =
  /(?<!\p{L})(?:\p{Lu}{2,3}|\p{Lu}\p{L}{1,2}(?=[\s-]+\p{Lu}\p{L}))(?!\p{L})/gu;
// Standalone lowercase Italian "e", skipping hyphenated compounds ("e-mail")
// and abbreviations ("e.g.", "i.e.").
const STANDALONE_ITALIAN_E = /(?<![\p{L}.-])e(?![\p{L}.-])/gu;

/**
 * Result of classifying one text against the app's supported languages:
 * - `supported`: clear evidence of one of the app's locales.
 * - `unsupported`: clear evidence of a language the app does not translate.
 * - `unknown`: too short or ambiguous to tell.
 */
export type TextLanguageDetection =
  | Readonly<{ kind: "supported"; locale: SupportedLocale }>
  | Readonly<{ kind: "unsupported" }>
  | Readonly<{ kind: "unknown" }>;

function _getChineseDetection(text: string): TextLanguageDetection {
  const traditionalCount = [...text.matchAll(TRADITIONAL_ONLY_CHARACTERS)]
    .length;
  const simplifiedCount = [...text.matchAll(SIMPLIFIED_ONLY_CHARACTERS)].length;
  if (traditionalCount === simplifiedCount) {
    return { kind: "unknown" };
  }
  return {
    kind: "supported",
    locale: traditionalCount > simplifiedCount ? "zh-Hant" : "zh-Hans",
  };
}

function _getExtraUnsupportedScore(options: {
  text: string;
  words: readonly string[];
}): number {
  const { text, words } = options;
  const hasItalianTrigger = words.includes("per") || words.includes("non");
  const hasGermanTrigger = words.includes("die");
  const italianPoints = hasItalianTrigger
    ? words.filter((word) => {
        return word === "i";
      }).length + (text.match(STANDALONE_ITALIAN_E)?.length ?? 0)
    : 0;
  const germanPoints = hasGermanTrigger
    ? words.filter((word) => {
        return word === "in";
      }).length
    : 0;
  return italianPoints + germanPoints;
}

function _scoreLanguage(options: {
  text: string;
  words: readonly string[];
  language: ScoredLanguage;
  languageWords: ReadonlySet<string>;
}): number {
  const { text, words, language, languageWords } = options;
  const matchedWordCount = words.filter((word) => {
    return languageWords.has(word);
  }).length;
  if (matchedWordCount === 0) {
    return 0;
  }
  const initialScore =
    matchedWordCount +
    (language === "unsupported"
      ? _getExtraUnsupportedScore({ text, words })
      : 0);
  return SPELLING_CLUES.filter(propEq("language", language)).reduce(
    (score, clue) => {
      return clue.pattern.test(text) ? score + clue.points : score;
    },
    initialScore,
  );
}

function _classifyWords(text: string): TextLanguageDetection {
  const words =
    text
      .replace(SHORT_NAME_OR_CODE, " ")
      .toLowerCase()
      .match(/\p{L}+/gu) ?? [];
  const [best, runnerUp] = objectEntries(LANGUAGE_WORDS)
    .map(([language, languageWords]) => {
      return {
        language,
        score: _scoreLanguage({ text, words, language, languageWords }),
      };
    })
    .sort((left, right) => {
      return right.score - left.score;
    });
  // A tie, including one at zero, says nothing about the language.
  if (!best || !runnerUp || best.score === runnerUp.score) {
    return { kind: "unknown" };
  }
  const isOneShortWord =
    best.score === 1 &&
    words.some((word) => {
      return word.length < 4 && LANGUAGE_WORDS[best.language].has(word);
    });
  if (isOneShortWord) {
    return { kind: "unknown" };
  }
  return best.language === "unsupported"
    ? { kind: "unsupported" }
    : { kind: "supported", locale: best.language };
}

function _classifyByScript(
  normalized: string,
): TextLanguageDetection | undefined {
  const latinWordCount = normalized.match(LATIN_WORD)?.length ?? 0;
  const arabicWordCount = normalized.match(ARABIC_LETTER_WORD)?.length ?? 0;
  const hanCount = normalized.match(HAN_CHAR)?.length ?? 0;
  const kanaOrHangulCount = normalized.match(KANA_OR_HANGUL_CHAR)?.length ?? 0;
  const otherScriptWords = normalized.match(OTHER_SCRIPT_WORD) ?? [];
  const otherScriptWordCount = otherScriptWords.length;
  const otherScriptLetterCount = otherScriptWords.join("").length;

  if (
    kanaOrHangulCount > 0 &&
    kanaOrHangulCount + hanCount >
      Math.max(latinWordCount, arabicWordCount, otherScriptWordCount)
  ) {
    return { kind: "unsupported" };
  }
  if (
    otherScriptWordCount >
      Math.max(latinWordCount, arabicWordCount, hanCount) &&
    otherScriptLetterCount >= 2
  ) {
    return { kind: "unsupported" };
  }
  if (
    arabicWordCount > Math.max(latinWordCount, hanCount, otherScriptWordCount)
  ) {
    return NON_ARABIC_LETTERS.test(normalized)
      ? { kind: "unsupported" }
      : { kind: "supported", locale: "ar" };
  }
  if (
    hanCount > Math.max(latinWordCount, arabicWordCount, otherScriptWordCount)
  ) {
    return _getChineseDetection(normalized);
  }
  return undefined;
}

/**
 * Classifies one text as a supported app language, an unsupported language, or
 * unknown when the text is too short or ambiguous to tell.
 *
 * Called by `getSupportedLocaleFromText` and
 * `getConversationLocaleFromMessages` so thread fallback stops on unsupported
 * languages while continuing past inconclusive messages.
 */
export function getLanguageDetectionFromText(
  text: string,
): TextLanguageDetection {
  const normalized = text.normalize("NFC");
  return _classifyByScript(normalized) ?? _classifyWords(normalized);
}
