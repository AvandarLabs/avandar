import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ComponentMaterialReturn } from "../ComponentMaterialReturn";
import { DEFAULT_INPUT, fixtures } from "../ComponentMaterialReturn.fixtures";
import { inputSchema, type Input } from "../ComponentMaterialReturn.schema";
import type {
  Box,
  Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme its tests use. */
export const materialStage = makeCardStage<Input>({
  presetId: "component-material-return",
  Preset: ComponentMaterialReturn,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

/** Draws the preset in a theme whose fades take longer than any step here. */
export const slowStage = makePresetStage<Input>({
  presetId: "component-material-return",
  Preset: ComponentMaterialReturn,
  inputSchema,
  themes: [
    makeClassicTheme({
      name: "slow-fades",
      semantic: {
        motion: { chip: 60, exit: { duration: 60 }, depart: { duration: 60 } },
      },
    }),
  ],
});

function _getFixture(id: string): Input {
  const fixture = fixtures.find(propEq("id", id));
  assert.ok(fixture, id);
  return fixture.input;
}

const [shell, motor, frame, filter] = DEFAULT_INPUT.parts;

/** Inputs by what each one shows. */
export const MATERIAL_INPUTS = {
  /** One part to reuse, repair, recycling and residue, one from outside. */
  default: DEFAULT_INPUT,
  /** Two parts, neither of which goes into the new assembly. */
  minimum: _getFixture("minimum"),
  /** Reuse and repair by turns, and three parts from outside. */
  dense: _getFixture("dense"),
  /** No part from outside. */
  changed: _getFixture("changed"),
  /** Six repairs, then three parts from outside. */
  allRepaired: _getFixture("equipment-module-repair"),
  /** Six parts for the nearer bin. */
  allRecycled: _getFixture("equipment-module-recycle"),
  /** Six parts for the farther bin, and nothing assembled. */
  allResidue: _getFixture("appliance-residue"),
  /** As dense as the default gets on the large board. */
  fourAssembled: {
    ...DEFAULT_INPUT,
    assemblyShape: "appliance",
    parts: [
      { ...shell, route: "repair" },
      { ...motor, route: "reuse" },
      frame,
      filter,
    ],
    replacementInputs: [
      { id: "new-a", label: "New belt", massKg: 0.5 },
      { id: "new-b", label: "New seal", massKg: 0.25 },
    ],
  },
  /** The lightest and the heaviest part an author may name. */
  extremeMasses: {
    ...DEFAULT_INPUT,
    parts: [
      { ...shell, massKg: 100 },
      { ...motor, massKg: 0.01 },
      { ...frame, massKg: 33.333333333333336 },
      filter,
    ],
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const MATERIAL_INPUT_NAMES = Object.keys(
  MATERIAL_INPUTS,
) as ReadonlyArray<keyof typeof MATERIAL_INPUTS>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawMaterial({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<Shot>): string {
  return materialStage.draw({ input, ...shot });
}

/** Everything a frame paints under one mark, or under one of its values. */
export function getMarkedInk({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** The box around a mark of a frame, or undefined if it is not painted. */
export function getMarkedBox({
  markup,
  ...mark
}: Readonly<{ markup: string; name: string; value?: string }>):
  | Box
  | undefined {
  return getUnion(
    getMarkedInk({ ink: getPaintedInkFromMarkup(markup), ...mark }),
  );
}

/** One part as a frame paints it. */
export type DrawnPart = Box & { index: number; id: string; mass: number };

/** The parts of a frame, each with the box of its own outline. */
export function listParts(markup: string): DrawnPart[] {
  const ink = getMarkedInk({
    ink: getPaintedInkFromMarkup(markup),
    name: "data-part",
  });
  return [
    ...new Set(
      ink.map(({ data }) => {
        return data["data-part"];
      }),
    ),
  ].map((value) => {
    const pieces = getMarkedInk({ ink, name: "data-part", value });
    const { data } = pieces[0];
    return {
      ...getUnion(pieces)!,
      index: Number(value),
      id: data["data-part-id"],
      mass: Number(data["data-mass"]),
    };
  });
}

/** Where the middle of the hand is. */
export function getHand(markup: string): { x: number; y: number } {
  const box = getMarkedBox({ markup, name: "data-hand" });
  assert.ok(box, "no hand");
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
}

/** The texts of a frame. */
export function listTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(drawMaterial(shot)).map(({ label }) => {
    return label;
  });
}

/** When a part is picked up, set down and let go, and rests in the cradle. */
type PartCues = {
  grip: number;
  lift: number;
  rest?: { from: number; to: number };
  land: number;
  release: number;
};

/** The densest board, by the frames its record names. */
export const DENSE_CUES: readonly PartCues[] = [
  ...[31, 40, 49, 58, 67, 76].map((grip) => {
    return {
      grip,
      lift: grip + 1.25,
      rest: { from: grip + 3.5, to: grip + 5.5 },
      land: grip + 7,
      release: grip + 7.5,
    };
  }),
  ...[85, 93, 101].map((grip) => {
    return { grip, lift: grip + 1.25, land: grip + 6, release: grip + 6.5 };
  }),
];

/** The default board: when each part is picked up, and has landed. */
export const DEFAULT_CUES = [
  { grip: 31, landsBy: 44 },
  { grip: 45, landsBy: 56, rest: { from: 50, to: 52 } },
  { grip: 59, landsBy: 71 },
  { grip: 72, landsBy: 84 },
  { grip: 85, landsBy: 98 },
];
