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

const JAPANESE_KANA_OR_KOREAN =
  /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

function _getChineseLocale(text: string): SupportedLocale | undefined {
  const traditionalCount = [...text.matchAll(TRADITIONAL_ONLY_CHARACTERS)]
    .length;
  const simplifiedCount = [...text.matchAll(SIMPLIFIED_ONLY_CHARACTERS)].length;
  if (traditionalCount === simplifiedCount) {
    return undefined;
  }
  return traditionalCount > simplifiedCount ? "zh-Hant" : "zh-Hans";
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
  return SPELLING_CLUES.filter(propEq("language", language)).reduce(
    (score, clue) => {
      return clue.pattern.test(text) ? score + clue.points : score;
    },
    matchedWordCount,
  );
}

function _getLocaleFromWords(text: string): SupportedLocale | undefined {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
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
    return undefined;
  }
  return best.language === "unsupported" ? undefined : best.language;
}

/**
 * Gets the app language a text is written in, or undefined when the text is
 * too short to tell or is in a language the app has no translations for. It
 * prefers "not sure" to a guess, so callers need a fallback.
 *
 * Use it to pick a translation that matches something a person typed, for
 * example the sentence the chat adds below an answer.
 */
export function getSupportedLocaleFromText(
  text: string,
): SupportedLocale | undefined {
  const normalized = text.normalize("NFC");
  if (JAPANESE_KANA_OR_KOREAN.test(normalized)) {
    return undefined;
  }
  if (/\p{Script=Arabic}/u.test(normalized)) {
    return NON_ARABIC_LETTERS.test(normalized) ? undefined : "ar";
  }
  if (/\p{Script=Han}/u.test(normalized)) {
    return _getChineseLocale(normalized);
  }
  return _getLocaleFromWords(normalized);
}
