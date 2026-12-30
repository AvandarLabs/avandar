/** The frames on which each step of the publication starts and stands. */
export const SNAPSHOT_CUES = {
  /** The scene is fully there, whatever tempo the theme has. */
  openEnd: 28,
  /** The chosen cells get their outline. */
  choose: 13,
  /** Every chosen cell has its outline. */
  chooseEnd: 43,
  /** The first row sets out for the published card. */
  copy: 44,
  /** The frames all rows share, whatever their number. */
  copyFrames: 44,
  /** Title, revision and audience close the card. */
  publish: 88,
  /** They are fully there. */
  publishEnd: 112,
  /** The source cell that is about to change is marked. */
  mark: 113,
  /** It has its mark, and still its old value. */
  markEnd: 122,
  /** The source takes its new value, and the copy is marked beside it. */
  edit: 123,
  /** The copy has its mark. */
  editEnd: 133,
} as const;
