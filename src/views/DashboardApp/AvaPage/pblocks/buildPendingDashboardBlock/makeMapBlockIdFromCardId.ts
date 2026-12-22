const CARD_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Returns a deterministic Map Puck block id for a confirmed card, or
 * undefined when `cardId` is empty or malformed. Use it when a Map card
 * retry must reuse the same block id instead of inserting a duplicate.
 */
export function makeMapBlockIdFromCardId(cardId: string): string | undefined {
  const trimmed = cardId.trim();
  return CARD_ID_PATTERN.test(trimmed) ? `Map-card-${trimmed}` : undefined;
}
