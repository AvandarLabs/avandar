import { propGt } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { EntitySpineAssembly } from "../EntitySpineAssembly";
import { DEFAULT_INPUT, FIXTURES } from "../EntitySpineAssembly.fixtures";
import { inputSchema } from "../EntitySpineAssembly.schema";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";
import type { Input } from "../EntitySpineAssembly.schema";

/** Draws the preset under every theme its tests use. */
export const spineStage = makeCardStage<Input>({
  presetId: "entity-spine-assembly",
  Preset: EntitySpineAssembly,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

const SEVEN = [12, 0, 40, 5.5, 100, 7, 3];

function _makeRecords(
  owners: ReadonlyArray<[entityId: string, value: number]>,
): Input["observations"] {
  return owners.map(([entityId, value], index) => {
    return { id: `r${index + 1}`, entityId, value };
  });
}

/** Inputs by how the records are spread over the rows. */
export const SPINE_INPUTS = {
  default: DEFAULT_INPUT,
  recordsHidden: { ...DEFAULT_INPUT, showSourceRows: false },
  minimum: FIXTURES[1].input,
  dense: FIXTURES[2].input,
  changed: FIXTURES[3].input,
  sevenInOne: {
    ...DEFAULT_INPUT,
    observations: _makeRecords(
      SEVEN.map((value) => {
        return ["b", value];
      }),
    ),
  },
  /** Three records above a row that keeps a running sum. */
  mixed: {
    ...DEFAULT_INPUT,
    observations: _makeRecords([
      ["a", 1],
      ["a", 2],
      ["a", 3],
      ["b", 10],
      ["b", 20],
      ["b", 30],
      ["b", 40],
    ]),
  },
  /** Every row full, long names, and values with as many digits as fit. */
  longWords: {
    ...DEFAULT_INPUT,
    entities: [
      { id: "north-1", label: "Northern river site" },
      { id: "south-22", label: "Southern river site" },
      { id: "east", label: "Eastern forest edge" },
      { id: "west", label: "Western forest edge" },
    ],
    observations: [
      { id: "record-0001", entityId: "north-1", value: 0.12345678901234566 },
      { id: "record-0002", entityId: "north-1", value: 100 },
      { id: "record-0003", entityId: "north-1", value: 12.5 },
      { id: "record-0004", entityId: "south-22", value: 98.76543210987654 },
      { id: "record-0005", entityId: "south-22", value: 0 },
      { id: "record-0006", entityId: "west", value: 0 },
    ],
    field: {
      label: "Bags of seed counted",
      unit: "full bags of seed",
      missingLabel: "Nothing recorded here",
    },
  },
} satisfies Record<string, Input>;

/** One frame, of the default input unless another is named. */
export type SpineShot = {
  input?: Input;
  frame: number;
  themeName?: string;
};

/** Frames that were already drawn, since the tests look at them many times. */
const MARKUP = new Map<string, string>();
const INK = new Map<string, Ink[]>();

/** One frame's markup. */
export function drawSpine({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<SpineShot>): string {
  const key = JSON.stringify([input, shot.frame, shot.themeName]);
  const markup = MARKUP.get(key) ?? spineStage.draw({ input, ...shot });
  MARKUP.set(key, markup);
  return markup;
}

/** The painted ink of a frame that carries a data attribute. */
export function getSpineInk({
  name,
  value,
  ...shot
}: Readonly<SpineShot & Readonly<{ name: string; value?: string }>>): Ink[] {
  const markup = drawSpine(shot);
  const ink =
    INK.get(markup) ??
    getPaintedInkFromMarkup(markup).filter(propGt("opacity", 0));
  INK.set(markup, ink);
  return ink.filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** What words say, and where and how they stand. */
export function getPlacesFromWords(
  words: readonly Word[],
): Array<Box & { label: string }> {
  return words.map(({ label, left, right, top, bottom }) => {
    return { label, left, right, top, bottom };
  });
}

/** The words of a frame. */
export function getSpineWords(shot: Readonly<SpineShot>): Word[] {
  return getWordsFromMarkup(drawSpine(shot));
}
