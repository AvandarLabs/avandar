import { prop } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { SchoolLunchTrayComposition } from "../SchoolLunchTrayComposition";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  minimumInput,
} from "../SchoolLunchTrayComposition.fixtures";
import { inputSchema, type Input } from "../SchoolLunchTrayComposition.schema";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme its tests use. */
export const lunchStage = makeCardStage<Input>({
  presetId: "school-lunch-tray-composition",
  Preset: SchoolLunchTrayComposition,
  inputSchema,
  typeSteps: ["3xs", "xs", "2xl"],
});

/** Inputs by what each one shows. */
export const LUNCH_INPUTS = {
  /** One tray of four lacks its fruit. */
  default: DEFAULT_INPUT,
  /** One fruit on one tray, with names and accent off. */
  changed: changedInput,
  /** Six full trays with four components each. */
  dense: denseInput,
  /** Two empty trays. */
  minimum: minimumInput,
  /** Two components that look alike, and only one of them on each tray. */
  sameSymbols: {
    ...DEFAULT_INPUT,
    plannedComponents: [
      { id: "apple", label: "Apple", symbol: "fruit" },
      { id: "plum", label: "Plum", symbol: "fruit" },
    ],
    trays: [
      { learnerId: "a", componentIds: ["apple"] },
      { learnerId: "b", componentIds: ["plum"] },
      { learnerId: "c", componentIds: ["plum", "apple"] },
      { learnerId: "d", componentIds: ["apple"] },
    ],
  },
  /** Long names with a gap in every row of a full table. */
  longNames: {
    ...DEFAULT_INPUT,
    learners: ["a", "b", "c", "d", "e", "f"].map((id) => {
      return { id, label: `Alexandria Qu. ${id.toUpperCase()}` };
    }),
    plannedComponents: [
      { id: "grain", label: "Brown rice pilaf", symbol: "grain" },
      { id: "beans", label: "Black bean stew", symbol: "beans" },
      { id: "greens", label: "Steamed vegetables", symbol: "vegetables" },
      { id: "milk", label: "Cup of cold milk", symbol: "cup" },
    ],
    trays: ["a", "b", "c", "d", "e", "f"].map((learnerId, index) => {
      return {
        learnerId,
        componentIds: ["grain", "beans", "greens", "milk"].filter(
          (_, component) => {
            return component !== index % 4;
          },
        ),
      };
    }),
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const LUNCH_INPUT_NAMES = Object.keys(LUNCH_INPUTS) as ReadonlyArray<
  keyof typeof LUNCH_INPUTS
>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawLunch({
  input = LUNCH_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return lunchStage.draw({ input, ...shot });
}

/** The texts of a frame. */
export function listTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(drawLunch(shot)).map(prop("label"));
}

/** Everything a frame paints under one mark, and under values of others. */
export function getMarkedInk({
  markup,
  name,
  where = {},
}: Readonly<{
  markup: string;
  name: string;
  where?: Readonly<Record<string, string>>;
}>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return (
      data[name] !== undefined &&
      Object.entries(where).every(([key, value]) => {
        return data[key] === value;
      })
    );
  });
}

/** What a frame paints of one component on the tray of one learner. */
export function getSlotInk({
  markup,
  name,
  learnerId,
  componentId,
}: Readonly<{
  markup: string;
  name: string;
  learnerId: string;
  componentId: string;
}>): Ink[] {
  return getMarkedInk({
    markup,
    name,
    where: { "data-tray-for": learnerId, "data-compartment": componentId },
  });
}

/** Every slot of an input, and whether its component is on the tray. */
export function listSlots(input: Input): Array<{
  learnerId: string;
  componentId: string;
  index: number;
  isServed: boolean;
}> {
  return input.trays.flatMap(({ learnerId, componentIds }) => {
    return input.plannedComponents.map(({ id }, index) => {
      return {
        learnerId,
        componentId: id,
        index,
        isServed: componentIds.includes(id),
      };
    });
  });
}

/** How low each tray stands. */
export function listTrayYs(markup: string): number[] {
  return Array.from(
    markup.matchAll(
      /data-tray-for="[^"]*" transform="translate\(0 ([-.\de]+)\)/g,
    ),
    ([, y]) => {
      return Number(y);
    },
  );
}

/** The dense input holds characters that the studio fonts do not have. */
export function getPaintThemesForInput(name: string): string[] {
  return lunchStage.paintThemes.filter((themeName) => {
    return name !== "dense" || !themeName.includes("studio");
  });
}
