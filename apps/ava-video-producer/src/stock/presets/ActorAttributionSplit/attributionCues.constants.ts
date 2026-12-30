/** The frames of one entry, on every theme. */
export type EntryCues = {
  /** Its mark leaves the stamp. */
  leave: number;
  /** The mark lies on its row. */
  land: number;
  /** Its words stand in the row. */
  write: number;
};

/** The frames of the entries, from the first row of the record down. */
export const ENTRY_CUES: readonly EntryCues[] = [
  { leave: 20, land: 32, write: 33 },
  { leave: 44, land: 56, write: 57 },
  { leave: 96, land: 109, write: 110 },
  { leave: 117, land: 131, write: 132 },
];

/** The change from one account to two, and what the record says about it. */
export const ACCOUNT_CUES = {
  /** The shared stamp starts to go, and the reason for it is named. */
  separate: 63,
  /** The shared stamp has gone, and the first own stamp comes. */
  own: 78,
  /** Both own stamps stand under every theme. */
  seated: 93,
  /** The divider and the words about earlier entries stand. */
  history: 138,
} as const;
