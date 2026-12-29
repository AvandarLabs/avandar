import {
  getWordsFromMarkup,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { FilterSubscriptionScope } from "../FilterSubscriptionScope";
import { DEFAULT_INPUT, fixtures } from "../FilterSubscriptionScope.fixtures";
import { inputSchema } from "../FilterSubscriptionScope.schema";
import type { Input } from "../FilterSubscriptionScope.schema";

/** Draws the preset under every theme its tests use. */
export const subscriptionStage = makeCardStage<Input>({
  presetId: "filter-subscription-scope",
  Preset: FilterSubscriptionScope,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

const [one, two, three] = DEFAULT_INPUT.views;

/** Inputs by what each one shows. */
export const SUBSCRIPTION_INPUTS = {
  default: DEFAULT_INPUT,
  /** Two views. */
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  /** The other category, and rows that are out are hidden. */
  changed: fixtures[3].input,
  /** The view of its own stands between the two that listen. */
  middleFree: { ...DEFAULT_INPUT, views: [one, three, two] },
  /** Every row has the category, so the filter takes nothing away. */
  allMatch: {
    ...DEFAULT_INPUT,
    records: DEFAULT_INPUT.records.map((record) => {
      return { ...record, category: "West" };
    }),
  },
} satisfies Record<string, Input>;

/** The left and the right edge of one view. */
export function getViewSides({
  input,
  index,
}: Readonly<{ input: Input; index: number }>): {
  left: number;
  right: number;
} {
  const step = (864 + 18) / input.views.length;
  return { left: 48 + index * step, right: 48 + (index + 1) * step - 18 };
}

/** The words painted in one view, from top to bottom. */
export function getViewWords({
  markup,
  input,
  index,
}: Readonly<{ markup: string; input: Input; index: number }>): Word[] {
  const { left, right } = getViewSides({ input, index });
  return getWordsFromMarkup(markup)
    .filter((word) => {
      return word.top > 140 && word.left >= left && word.left < right;
    })
    .sort((first, other) => {
      return first.bottom - other.bottom || first.left - other.left;
    });
}
