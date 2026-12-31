import { propGt } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { SchemaPlanLocalExecution } from "../SchemaPlanLocalExecution";
import { DEFAULT_INPUT, FIXTURES } from "../SchemaPlanLocalExecution.fixtures";
import { inputSchema } from "../SchemaPlanLocalExecution.schema";
import type { Input } from "../SchemaPlanLocalExecution.schema";

/** Draws the preset under every theme its tests use. */
export const planStage = makeCardStage<Input>({
  presetId: "schema-plan-local-execution",
  Preset: SchemaPlanLocalExecution,
  inputSchema,
  typeSteps: ["xs", "md", "xl", "2xl"],
});

const SOUTH: Input = {
  ...DEFAULT_INPUT,
  request: {
    question: "Total items for South?",
    selectedCategory: "South",
    planLabel: "Filter South, then sum Items",
  },
};

/** Inputs by what is asked for and what the rows show. */
export const PLAN_INPUTS = {
  default: DEFAULT_INPUT,
  south: SOUTH,
  rowsHidden: { ...SOUTH, showRows: false },
  minimum: FIXTURES[1].input,
  dense: FIXTURES[2].input,
  changed: FIXTURES[3].input,
  /** Six rows, and as many words as each field has room for. */
  longWords: {
    ...DEFAULT_INPUT,
    columns: { category: "Regional warehouse", measure: "Items on the shelf" },
    rows: [
      { id: "1", category: "North harbour", value: 12.5 },
      { id: "2", category: "South", value: 40 },
      { id: "3", category: "North harbour", value: 100 },
      { id: "4", category: "East", value: 7 },
      { id: "5", category: "West", value: 0 },
      { id: "6", category: "North harbour", value: 100 },
    ],
    request: {
      question: "How many items are on the shelves in North harbour?",
      selectedCategory: "North harbour",
      planLabel: "Keep North harbour, sum 3 rows, return",
    },
    boundaryLabels: {
      local: "Everything on this one device",
      remote: "The planner on another server",
      outbound: "The question and column names",
      inbound: "The steps that were suggested",
      result: "The sum made on this device",
    },
  },
} satisfies Record<string, Input>;

/** One frame, of the default input unless another is named. */
export type PlanShot = {
  input?: Input;
  frame: number;
  themeName?: string;
};

/** Frames that were already drawn, since the tests look at them many times. */
const MARKUP = new Map<string, string>();

/** One frame's markup. */
export function drawPlan({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<PlanShot>): string {
  const key = JSON.stringify([input, shot.frame, shot.themeName]);
  const markup = MARKUP.get(key) ?? planStage.draw({ input, ...shot });
  MARKUP.set(key, markup);
  return markup;
}

/** Ink that was already read, since the tests look at a frame many times. */
const INK = new Map<string, Ink[]>();

/** The painted ink of a frame that carries a data attribute. */
export function getPlanInk({
  name,
  value,
  ...shot
}: Readonly<PlanShot & Readonly<{ name: string; value?: string }>>): Ink[] {
  const key = JSON.stringify([shot.input, shot.frame, shot.themeName]);
  const ink =
    INK.get(key) ??
    getPaintedInkFromMarkup(drawPlan(shot)).filter(propGt("opacity", 0));
  INK.set(key, ink);
  return ink.filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}
