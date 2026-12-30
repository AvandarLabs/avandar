/** A rectangle on the stage. */
type Box = {
  /** The left edge. */
  x: number;
  /** The upper edge. */
  y: number;
  /** From the left edge to the right one. */
  width: number;
  /** From the upper edge to the lower one. */
  height: number;
};

/** The size of a card that travels. */
type CardSize = Pick<Box, "width" | "height">;

/** The room of words at the planner or under the plan. */
type NoteRoom = {
  /** The first baseline. */
  y: number;
  /** The deepest that letters reach. */
  bottom: number;
  /** The widest line. */
  width: number;
  /** The most lines at the usual size. */
  maxLines: number;
};

/** The two sides, which never move. */
export const PLAN_PANELS: Record<"local" | "remote", Box> = {
  /** The device. */
  local: { x: 30, y: 95, width: 540, height: 455 },
  /** The planner. */
  remote: { x: 618, y: 95, width: 310, height: 455 },
};

/** The size of the question card, and of the plan with its description. */
export const PLAN_CARDS: Record<"question" | "plan", CardSize> = {
  /** The card that goes to the planner. */
  question: { width: 280, height: 186 },
  /** The card that comes back. */
  plan: { width: 280, height: 162 },
};

/** Where the cards stand and at what height they cross the border. */
export const PLAN_PLACES = {
  /** The upper edge of both while they travel, inside the free lane. */
  top: 108,
  /** The left edge of the question on the device. */
  askedX: 55,
  /** The left edge of the plan on the device. */
  dockedX: 60,
  /** The left edge of both at the planner. */
  remoteX: 630,
  /** The upper edge of the question once the planner has it. */
  receivedY: 340,
} as const;

/** The words about the cards that go over the border. */
export const PLAN_NOTES: Record<"received" | "description", NoteRoom> = {
  /** About the question, above its place at the planner. */
  received: { y: 288, bottom: 334, width: 268, maxLines: 3 },
  /** About the plan, under it, from the upper edge of the card of both. */
  description: { y: 114, bottom: 158, width: 256, maxLines: 3 },
};

/** The rows on the device. */
export const PLAN_ROWS = {
  /** The left edge of all rows. */
  left: 50,
  /** The upper edge of the first one. */
  top: 342,
  /** From the left edge to the right one. */
  width: 500,
  /** From the upper edge of one row to its lower one. */
  height: 30,
  /** From the upper edge of one row to the next. */
  pitch: 32,
  /** The left edge of the categories. */
  category: 60,
  /** The left edge of the measured values. */
  measure: 310,
  /** The left edge of the marks. */
  mark: 520,
} as const;
