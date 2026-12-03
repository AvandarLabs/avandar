/** Authored WordReveal rendering token. */
export const ARROW_AT = 51;
/** Authored WordReveal rendering token. */
export const RULE_AT = 62;
/** Authored WordReveal rendering token. */
export const NOTES_AT = 73;
/** Starting word translation, in multiples of each masked word’s size. */
export const WORD_DROP = 1.12;

/** Fixed positional geometry shared by WordReveal masks and admission. */
export const WORD_MASKS = [
  { x: 76, y: 263, size: 91, width: 232, at: 15 },
  { x: 329, y: 263, size: 91, width: 236, at: 23 },
  { x: 72, y: 417, size: 137, width: 414, at: 36 },
] as const;
