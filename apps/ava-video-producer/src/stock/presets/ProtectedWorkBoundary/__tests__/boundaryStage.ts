import { propGt } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getMarkedInk } from "../../ComponentMaterialReturn/__tests__/materialStage";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { ProtectedWorkBoundary } from "../ProtectedWorkBoundary";
import { DEFAULT_INPUT, fixtures } from "../ProtectedWorkBoundary.fixtures";
import { inputSchema, type Input } from "../ProtectedWorkBoundary.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

type Slot = Input["slots"][number];

/** Draws the preset under every theme its tests use. */
export const boundaryStage = makeCardStage<Input>({
  presetId: "protected-work-boundary",
  Preset: ProtectedWorkBoundary,
  inputSchema,
  typeSteps: ["3xs", "xs"],
});

const { slots: usualSlots, request } = DEFAULT_INPUT;
const [a, b, c, d] = usualSlots;
const EMPTY: Slot = {
  id: "empty",
  label: "Block E",
  kind: "work",
  workLabel: null,
};
const [, , { input: dense }, { input: changed }] = fixtures;

/** A plan with a block for each letter, under its own name. */
function _makeSlots(kinds: ReadonlyArray<Slot["kind"] | "empty">): Slot[] {
  return kinds.map((kind, index) => {
    const id = `slot-${index}`;
    const label = `Block ${"ABCDEFGH"[index]}`;
    if (kind === "empty") {
      return { id, label, kind: "work", workLabel: null };
    }
    const workLabel = kind === "work" ? "Draft guide" : null;
    return { id, label, kind, workLabel };
  });
}

/** Eight blocks with several protected ones between both ends. */
const EIGHT: Input = {
  ...DEFAULT_INPUT,
  slots: _makeSlots([
    "rest",
    "learning",
    "work",
    "community",
    "rest",
    "work",
    "learning",
    "empty",
  ]),
  request: {
    ...request,
    requestedSlotId: "slot-0",
    placement: "reschedule",
    agreedSlotId: "slot-7",
  },
};

const LONG = "W".repeat(32);

/** One protected block at an end of the plan, right beside the free one. */
export function makeEdgeInput({
  numBlocks,
  side,
  label = DEFAULT_INPUT.labels.protected,
}: Readonly<{
  numBlocks: number;
  side: "left" | "right";
  label?: string;
}>): Input {
  const kinds = [
    ...Array<"work">(numBlocks - 2).fill("work"),
    "empty" as const,
    "rest" as const,
  ];
  const last = numBlocks - 1;
  const [requested, agreed] = side === "right" ? [last, last - 1] : [0, 1];
  return {
    ...EIGHT,
    slots: _makeSlots(side === "right" ? kinds : kinds.reverse()),
    request: {
      ...EIGHT.request,
      requestedSlotId: `slot-${requested}`,
      agreedSlotId: `slot-${agreed}`,
    },
    labels: { ...DEFAULT_INPUT.labels, protected: label },
  };
}

/** The narrowest blocks with the widest label and the widest result. */
function _makeLongEdge(side: "left" | "right"): Input {
  const input = makeEdgeInput({ numBlocks: 8, side, label: LONG });
  return { ...input, labels: { ...input.labels, rescheduled: LONG } };
}

/** Inputs by what each one shows. */
export const BOUNDARY_INPUTS = {
  default: DEFAULT_INPUT,
  /** Another protected block is asked for. */
  asksForD: { ...DEFAULT_INPUT, request: { ...request, requestedSlotId: "d" } },
  /** The request moves to a free block, with names and hatching. */
  rescheduledHatch: {
    ...DEFAULT_INPUT,
    slots: [a, b, c, d, EMPTY],
    request: { ...request, placement: "reschedule", agreedSlotId: "empty" },
  },
  /** The same without names, and with dots. */
  changed,
  /** Three blocks, the widest there are. */
  minimum: fixtures[1].input,
  minimumRescheduled: {
    ...DEFAULT_INPUT,
    slots: [EMPTY, a, c],
    request: { ...request, placement: "reschedule", agreedSlotId: "empty" },
  },
  /** The free block is far away, over several protected ones. */
  eightRescheduled: EIGHT,
  /** The last block is asked for, and the first one is free. */
  eightBack: {
    ...EIGHT,
    slots: _makeSlots([
      "empty",
      "learning",
      "work",
      "community",
      "rest",
      "work",
      "learning",
      "rest",
    ]),
    request: {
      ...EIGHT.request,
      requestedSlotId: "slot-7",
      agreedSlotId: "slot-0",
    },
  },
  /** Eight blocks with the longest names there are. */
  dense,
  denseRescheduled: {
    ...dense,
    request: {
      ...dense.request,
      placement: "reschedule",
      agreedSlotId: "slot-1",
    },
  },
  /** One narrow protected block at the edge, right beside the free one. */
  narrowRun: _makeLongEdge("right"),
  narrowRunLeft: _makeLongEdge("left"),
  /** The same with a label of ordinary words. */
  edgeLabel: makeEdgeInput({
    numBlocks: 8,
    side: "right",
    label: "Protected learning time",
  }),
} satisfies Record<string, Input>;

/** The inputs whose request waits. */
export const DEFERRED_INPUTS: Input[] = [
  BOUNDARY_INPUTS.default,
  BOUNDARY_INPUTS.asksForD,
  BOUNDARY_INPUTS.minimum,
  BOUNDARY_INPUTS.dense,
];

/** The inputs whose request moves to a free block. */
export const MOVED_INPUTS: Input[] = [
  BOUNDARY_INPUTS.rescheduledHatch,
  BOUNDARY_INPUTS.changed,
  BOUNDARY_INPUTS.minimumRescheduled,
  BOUNDARY_INPUTS.eightRescheduled,
  BOUNDARY_INPUTS.eightBack,
  BOUNDARY_INPUTS.denseRescheduled,
  BOUNDARY_INPUTS.narrowRun,
  BOUNDARY_INPUTS.narrowRunLeft,
  BOUNDARY_INPUTS.edgeLabel,
];

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawBoundary({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<Shot>): string {
  return boundaryStage.draw({ input, ...shot });
}

/** The painted boxes of the marks of a frame that is read more than once. */
export function readFrame(shot: Readonly<Shot>): {
  get: (name: string, value?: string) => Box | undefined;
} {
  const ink = getPaintedInkFromMarkup(drawBoundary(shot));
  return {
    get: (name, value) => {
      return getUnion(getMarkedInk({ ink, name, value }));
    },
  };
}

/** Every text of a frame that can be seen, with how strongly. */
export function listTexts(
  shot: Readonly<Shot>,
): Array<{ label: string; opacity: number }> {
  return getDrawnStockPaintFromMarkup(drawBoundary(shot))
    .texts.map(({ label, lines }) => {
      return { label, opacity: lines[0].opacity ?? 1 };
    })
    .filter(propGt("opacity", 0));
}

/** The words that say what came of the request. */
export function getResultWords({
  request: { placement },
  labels,
}: Input): string {
  return placement === "defer" ? labels.deferred : labels.rescheduled;
}

/** Whether a box is within another one from left to right. */
export function isWithinSides(inner: Box, outer: Box): boolean {
  return inner.left >= outer.left - 0.01 && inner.right <= outer.right + 0.01;
}

/** The protected blocks next to each other, by the IDs of each group. */
export function getProtectedGroups({ slots }: Input): string[][] {
  return slots.reduce<string[][]>((groups, { id, kind }, index) => {
    if (kind === "work") {
      return groups;
    }
    const isNext = index > 0 && slots[index - 1].kind !== "work";
    return isNext
      ? [...groups.slice(0, -1), [...groups.at(-1)!, id]]
      : [...groups, [id]];
  }, []);
}
