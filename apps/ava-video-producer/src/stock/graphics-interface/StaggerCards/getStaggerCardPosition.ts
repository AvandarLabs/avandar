/** Shares panel origins for StaggerCard and getStaggerCardsTextSlots. */
export function getStaggerCardPosition(index: number): {
  x: number;
  y: number;
} {
  return { x: 64 + (index % 3) * 284, y: 151 + Math.floor(index / 3) * 188 };
}
