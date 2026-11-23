/** Intrinsic geometry shared by the fork's slots, cards, heading and paths. */
export const DECISION_GEOMETRY = {
  center: 480,
  branchLeft: 40,
  branchWidth: 880,
  prompt: { x: 480, y: 72, width: 800 },
  scenario: { x: 480, y: 154 },
  selection: { x: 480, y: 557 },
  stem: { top: 174, bottom: 235 },
  condition: {
    halfWidth: 96,
    top: 302,
    width: 192,
    height: 72,
    baseline: 321,
    wrapWidth: 168,
  },
  outcome: {
    halfWidth: 104,
    top: 424,
    width: 208,
    height: 94,
    baseline: 449,
    wrapWidth: 184,
  },
  gate: { top: 382, bottom: 400 },
} as const;
/**
 * Arrival and gate cues shared by drawing and neighboring-text certificates.
 */
export const DECISION_TIMING = { conditionArrival: 20, gateClose: 60 } as const;
/** Returns the original evenly spaced branch center for slots and drawing. */
export function getDecisionBranchX(index: number, count: number): number {
  return getDecisionBranchXFromSpacing(
    index,
    DECISION_GEOMETRY.branchWidth / count,
  );
}

/**
 * Preserves caller-supplied spacing in DecisionBranches's authored geometry.
 */
export function getDecisionBranchXFromSpacing(
  index: number,
  branchSpacing: number,
): number {
  return DECISION_GEOMETRY.branchLeft + branchSpacing * (index + 0.5);
}
