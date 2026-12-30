/**
 * The frames one of several parts waits after the first, for example an edge
 * or a node of a walk. The first part never waits.
 */
export function getDelayFromStagger({
  index,
  stagger,
}: Readonly<{ index: number; stagger: number }>): number {
  // A tempo of 0 makes the stagger endless, or not a number when it is 0 too.
  return index === 0 ? 0 : index * (stagger || 0);
}
