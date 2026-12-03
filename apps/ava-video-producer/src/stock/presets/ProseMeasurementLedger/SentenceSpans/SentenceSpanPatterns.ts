/**
 * Semantic guide dash patterns keyed by observation role. Qualifier reads the
 * theme's dotted step (`undefined` here); all other roles keep distinct steps.
 */
export const SENTENCE_SPAN_PATTERNS: Record<string, string | undefined> = {
  subject: "1 0",
  metric: "5 2",
  value: "1 2",
  unit: "8 3",
  period: "3 2 1 2",
  qualifier: undefined,
};
