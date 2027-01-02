/**
 * A SQL condition on a shared label's column that `LabelCondition` or
 * `findCountSites` cannot evaluate.
 */
export class UnreadableConditionError extends Error {}
