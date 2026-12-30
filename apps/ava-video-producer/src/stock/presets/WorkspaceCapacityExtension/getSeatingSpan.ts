/** The frames on which the workspace changes. */
export const CAPACITY_CUES = {
  /** The tabs that ask for a place appear. */
  asked: 12,
  /** They can all be read, whatever the theme's motion is. */
  waiting: 39,
  /** The choice is shown. After this the edge moves out. */
  chosen: 40,
  /** The choice can be read, whatever the theme's motion is. */
  told: 48,
  /** The edge has reached the new limit. */
  extended: 65,
  /** The new limit is named, and its new places stand empty. */
  limit: 66,
  /** The first waiting tab sets out. */
  seating: 86,
  /** The last waiting tab is in its place. */
  seated: 125,
};

/** The frames on which one of the waiting tabs sets out and lands. */
export function getSeatingSpan({
  index,
  numWaiting,
}: Readonly<{ index: number; numWaiting: number }>): {
  from: number;
  to: number;
} {
  const { seating, seated } = CAPACITY_CUES;
  const getLanding = (numSeated: number) => {
    return seating + Math.floor(((seated - seating) * numSeated) / numWaiting);
  };
  return { from: getLanding(index), to: getLanding(index + 1) };
}
