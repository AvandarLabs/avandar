/**
 * Date-only token patterns (dashes as separators; used with normalized
 * inputs).
 */
export const PARSE_DATE_PORTION_FORMATS: readonly string[] = [
  "YYYY-MM-DD",
  "MM-DD-YYYY",
  "DD-MM-YYYY",
  "MMM-DD-YYYY",
  "MMMM-DD-YYYY",
];

/**
 * Time suffixes joined with `-` after the date portion. Empty means date-only.
 */
export const PARSE_TIME_PORTION_FORMATS: readonly string[] = [
  "",
  "HH-mm",
  "HH-mm-ss",
  "HH-mm-ss-SSS",
  "hh-mm-A",
  "hh-mm-a",
  "H-m-s",
];

/** Appended after date (and time if present) with a `-` before `Z`. */
export const PARSE_TIMEZONE_SUFFIX_FORMATS: readonly string[] = ["", "Z"];

/** Public type for normalized input classification. */
export type NormalizedInputClassification = {
  hasAmPmToken: boolean;
  hasFourDigitYear: boolean;
  hasLikelyTime: boolean;
};

/** Classify normalized input available to date utils callers. */
export function classifyNormalizedInput(
  normalized: string,
): NormalizedInputClassification {
  const parts = normalized.split("-").filter(Boolean);
  const hasFourDigitYear = /\d{4}/.test(normalized);
  const hasAmPmToken = /(?:^|-)(?:AM|PM|am|pm)(?:-|$)/.test(normalized);
  const hasLikelyTime = parts.length >= 4 || hasAmPmToken;
  return {
    hasAmPmToken,
    hasFourDigitYear,
    hasLikelyTime,
  };
}

const MIN_CHAR_RULES: ReadonlyArray<ReadonlyArray<readonly [string, number]>> =
  [
    [
      ["YYYY", 4],
      ["YY", 2],
    ],
    [
      ["MMMM", 3],
      ["MMM", 3],
      ["MM", 1],
      ["M", 1],
    ],
    [
      ["DD", 1],
      ["D", 1],
    ],
    [
      ["HH", 1],
      ["hh", 1],
      ["H", 1],
      ["h", 1],
    ],
    [
      ["mm", 1],
      ["m", 1],
    ],
    [
      ["ss", 1],
      ["s", 1],
    ],
    [
      ["SSS", 3],
      ["SS", 2],
      ["S", 1],
    ],
    [["Z", 1]],
  ];

/**
 * Returns a lower bound on the input length for a format to possibly match.
 * Use it, for example, to skip candidates whose minimum input length is too
 * large.
 */
export function minCharsForFormatPattern(format: string): number {
  const min = MIN_CHAR_RULES.reduce((total, alternatives) => {
    const matched = alternatives.find(([token]) => {
      return format.includes(token);
    });
    return total + (matched ? matched[1] : 0);
  }, 0);
  return Math.max(min, 4);
}

/**
 * Builds candidate format strings (deduped) for normalized dash-separated
 * inputs. Skips unlikely combinations using `classification` and `segment`
 * counts for performance.
 */
export function buildFallbackFormatCandidates(
  classification: NormalizedInputClassification,
  normalized: string,
): string[] {
  const segmentCount = normalized.split("-").filter(Boolean).length;
  const dateParts = PARSE_DATE_PORTION_FORMATS.filter((datePart) => {
    return classification.hasFourDigitYear || !datePart.includes("YYYY");
  });
  const timeParts = PARSE_TIME_PORTION_FORMATS.filter((timePart) => {
    if (timePart !== "" && !classification.hasLikelyTime && segmentCount <= 3) {
      return false;
    }
    if (
      (timePart === "hh-mm-A" || timePart === "hh-mm-a") &&
      !classification.hasAmPmToken &&
      segmentCount < 5
    ) {
      return false;
    }
    return true;
  });
  const candidates = dateParts.flatMap((datePart) => {
    return timeParts.flatMap((timePart) => {
      const dateTime = timePart === "" ? datePart : `${datePart}-${timePart}`;
      return PARSE_TIMEZONE_SUFFIX_FORMATS.map((tz) => {
        return tz === "" ? dateTime : `${dateTime}-${tz}`;
      });
    });
  });
  return [...new Set(candidates)];
}
