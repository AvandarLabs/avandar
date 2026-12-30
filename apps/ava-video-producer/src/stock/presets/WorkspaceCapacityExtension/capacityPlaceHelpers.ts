/** The tray that holds the places of the workspace. */
export const TRAY = {
  /** Its left side, which never moves. */
  left: 80,
  /** Its open top. */
  top: 220,
  /** Its base. */
  bottom: 390,
  /** What it takes beside its places. */
  margin: 20,
};

/** The places in the tray. */
export const PLACES = {
  /** Where the first one starts. */
  x: 87,
  /** From one place to the next. */
  pitch: 86,
  /** The top of every place. */
  y: 232,
  /** How wide a place is. */
  width: 84,
  /** How high a place is. */
  height: 145,
  /** What the edge of the tray leaves free beside a place. */
  clearance: 7,
};

/** A tab, in its place or waiting under the tray. */
export const TAB = {
  /** Where the tab in the first place starts. */
  x: 90,
  /** Its top while it is in a place. */
  seatedY: 240,
  /** Its top while it waits. */
  waitingY: 419,
  /** How wide it is. */
  width: 78,
  /** How high it is. */
  height: 132,
};

/** The room for the words over the tray and under it. */
export const WORDS = {
  /** Where they start. */
  x: 60,
  /** The room for a line of them. */
  width: 840,
};

/** Where a tab with a place of its own starts. */
export function getTabX(place: number): number {
  return TAB.x + place * PLACES.pitch;
}

/** The right edge of a tray with room for a number of places. */
export function getEdgeX(limit: number): number {
  return TRAY.left + TRAY.margin + limit * PLACES.pitch;
}
