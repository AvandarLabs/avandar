/** Where everything is, in units of the stage. */
export const LUNCH_PLACES = {
  /** The left edge of everything written. */
  left: 40,
  /** The rows of the plan stand side by side. */
  plan: { y: 47, width: 214, height: 62, step: 220 },
  /** A learner over their tray, and the room of the name over them. */
  learner: { nameY: 128, nameBottom: 172, nameWidth: 132, y: 190, size: 32 },
  /** A tray is one column of slots. It moves up from `waiting` to `top`. */
  tray: { step: 150, waiting: 244, top: 220, margin: 5 },
  /** A slot, from the middle of its tray and from its own top. */
  slot: { left: -65, width: 130, height: 70, step: 72 },
  /** The empty place for food in a slot. */
  well: { x: -50, y: 34, radius: 13 },
  /** Food appears this much above its place. */
  drop: 42,
} as const;

/** The middle of a learner's tray. */
export function getTrayX({
  index,
  numLearners,
}: Readonly<{ index: number; numLearners: number }>): number {
  return 480 + (index - (numLearners - 1) / 2) * LUNCH_PLACES.tray.step;
}
