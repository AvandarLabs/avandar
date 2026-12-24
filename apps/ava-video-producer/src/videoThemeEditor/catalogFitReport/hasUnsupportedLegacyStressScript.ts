const LEGACY_STRESS_SCRIPT_PATTERN =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Greek}\p{Extended_Pictographic}]/u;

/**
 * Returns whether an input payload contains non-Latin legacy stress scripts
 * (CJK, Greek, or emoji) outside the curated Latin/symbol font subset.
 */
export function hasUnsupportedLegacyStressScript(value: unknown): boolean {
  if (typeof value === "string") {
    return LEGACY_STRESS_SCRIPT_PATTERN.test(value);
  }
  if (Array.isArray(value)) {
    return value.some(hasUnsupportedLegacyStressScript);
  }
  if (value !== null && typeof value === "object") {
    return Object.values(value).some(hasUnsupportedLegacyStressScript);
  }
  return false;
}
