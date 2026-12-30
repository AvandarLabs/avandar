/** The frames on which the late word overturns the guess. */
export const EVIDENCE_CUES = {
  /** The numbers appear under the guess, one after the other. */
  numbers: 13,
  /** All of them can be read, whatever the theme's motion is. */
  numbersRead: 46,
  /** The word comes, together with its amber frame. */
  word: 49,
  /** The word can be read in full. */
  wordRead: 57,
  /** The bracket sets out from the word's row. */
  bracket: 58,
  /** It spans the whole column. */
  bracketWhole: 80,
  /** The decision appears in its own place. */
  decision: 82,
  /** It can be read in full, and nothing has left yet. */
  decisionRead: 98,
  /** The first copy leaves. */
  copies: 101,
  /** The last copy lies in its row at the latest. */
  copiesLanded: 124,
  /** Nothing moves any more. */
  rest: 128,
} as const;
