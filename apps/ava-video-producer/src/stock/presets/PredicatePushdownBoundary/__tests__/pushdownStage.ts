import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { PredicatePushdownBoundary } from "../PredicatePushdownBoundary";
import { DEFAULT_INPUT, fixtures } from "../PredicatePushdownBoundary.fixtures";
import { inputSchema } from "../PredicatePushdownBoundary.schema";
import type { Input } from "../PredicatePushdownBoundary.schema";

/** Draws the preset under every theme its tests use. */
export const pushdownStage = makeCardStage<Input>({
  presetId: "predicate-pushdown-boundary",
  Preset: PredicatePushdownBoundary,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

/** Inputs by what each one shows. */
export const PUSHDOWN_INPUTS = {
  default: DEFAULT_INPUT,
  /** Two rows, one of them fits, and no totals. */
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  /** At most 4, with a row that is exactly 4, and no totals. */
  changed: fixtures[3].input,
  noMatch: {
    ...DEFAULT_INPUT,
    predicate: { operator: ">=", threshold: 10 },
  },
  /** Eight rows that all fit. */
  allMatch: {
    ...DEFAULT_INPUT,
    rows: ["a", "b", "c", "d", "e", "f", "g", "h"].map((id, index) => {
      return { id, value: index + 5 };
    }),
  },
  /** One row that fits, among fractions below zero. */
  fractions: {
    ...DEFAULT_INPUT,
    rows: [
      { id: "a", value: -0.5 },
      { id: "b", value: -0.25 },
      { id: "c", value: -0.75 },
    ],
    predicate: { operator: ">=", threshold: -0.25 },
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const PUSHDOWN_INPUT_NAMES = Object.keys(
  PUSHDOWN_INPUTS,
) as ReadonlyArray<keyof typeof PUSHDOWN_INPUTS>;

/** The border between the source and the query. */
export const BORDER_X = 500;

/** Values of one `data-*` mark, in the order they are painted. */
export function getMarkValues({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): string[] {
  return [...markup.matchAll(new RegExp(` data-${name}="([^"]*)"`, "g"))].map(
    ([, value]) => {
      return value;
    },
  );
}
