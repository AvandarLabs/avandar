import type { DataPageSlugValidationFailure } from "@sbfn/data-pages/DataPagesRoutes/DataPagesRoutes.types.ts";

const SLUG_MIN_LENGTH = 3;
const SLUG_MAX_LENGTH = 64;

/**
 * A slug of this shape would be resolved as a data page id by `/d/<slugOrId>`,
 * so it can never be reached as a slug and would shadow a real data page.
 */
const UUID_SHAPED =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** Returns the format violation for a requested data page vanity slug. */
export function validateDataPageSlug(
  slug: string,
): DataPageSlugValidationFailure | undefined {
  if (!slug) {
    return { isValid: false, reason: "empty" };
  }
  if (slug.includes(" ")) {
    return { isValid: false, reason: "spaces" };
  }
  if (!slug.match(/^[a-z0-9-]+$/u)) {
    return { isValid: false, reason: "invalid_characters" };
  }
  if (UUID_SHAPED.test(slug)) {
    return { isValid: false, reason: "reserved" };
  }
  if (slug.length < SLUG_MIN_LENGTH) {
    return { isValid: false, reason: "too_short", limit: SLUG_MIN_LENGTH };
  }
  return slug.length > SLUG_MAX_LENGTH
    ? { isValid: false, reason: "too_long", limit: SLUG_MAX_LENGTH }
    : undefined;
}
