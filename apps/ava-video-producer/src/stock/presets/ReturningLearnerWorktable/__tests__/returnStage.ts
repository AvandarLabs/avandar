import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { ReturningLearnerWorktable } from "../ReturningLearnerWorktable";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  minimumInput,
  newActivitiesInput,
} from "../ReturningLearnerWorktable.fixtures";
import { inputSchema, type Input } from "../ReturningLearnerWorktable.schema";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { prop } from "@avandar/utils";

/** Draws the preset under every theme its tests use. */
export const returnStage = makeCardStage<Input>({
  presetId: "returning-learner-worktable",
  Preset: ReturningLearnerWorktable,
  inputSchema,
  typeSteps: ["3xs", "xl"],
});

/** Inputs by what each one shows. */
export const RETURN_INPUTS = {
  /** Two sheets, a review of the first one and one new task. */
  default: DEFAULT_INPUT,
  /** Two reviews of one sheet and a new task, without the trail. */
  changed: changedInput,
  /** Three new tasks, so nothing points at a sheet. */
  newActivities: newActivitiesInput,
  dense: denseInput,
  minimum: minimumInput,
  /** Three sheets, and each task reviews another one, the last one first. */
  crossed: {
    ...DEFAULT_INPUT,
    people: {
      learner: "Alexandra of room 12",
      teacher: "Bartholomew, tutor 7",
    },
    priorWork: [
      { id: "a", label: "A map of our own town.", form: "drawing" },
      { id: "b", label: "A letter to the mayor.", form: "writing" },
      { id: "c", label: "Counting all the bikes.", form: "number-work" },
    ],
    returnActivities: [
      { id: "x", label: "Count the bikes once more.", priorWorkId: "c" },
      { id: "y", label: "Read the letter out loud.", priorWorkId: "b" },
      { id: "z", label: "Add your street to the map.", priorWorkId: "a" },
    ].map((activity) => {
      return { ...activity, kind: "review" as const };
    }),
    activityLabels: {
      retained: "Work from last winter",
      review: "Look at it once again",
      new: "Something new today",
    },
    periodLabels: {
      before: "The lessons last winter",
      interruption: "Months out of school",
      return: "First lesson in spring",
    },
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const RETURN_INPUT_NAMES = Object.keys(RETURN_INPUTS) as ReadonlyArray<
  keyof typeof RETURN_INPUTS
>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawReturn({
  input = RETURN_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return returnStage.draw({ input, ...shot });
}

/** The texts of a frame. */
export function listTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(drawReturn(shot)).map(prop("label"));
}

/** Everything a frame paints under one mark, or under one value of it. */
export function getMarkedInk({
  markup,
  name,
  value,
}: Readonly<{ markup: string; name: string; value?: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** Where the group under a mark has been moved to. */
export function getPlace(
  markup: string,
  mark: string,
): { x: number; y: number } | undefined {
  const match = markup.match(
    new RegExp(
      `${mark}[^>]* transform="translate\\(([-.\\de]+) ([-.\\de]+)\\)"`,
    ),
  );
  return match ? { x: Number(match[1]), y: Number(match[2]) } : undefined;
}

/** The dense input holds characters that the studio fonts do not have. */
export function getPaintThemesForInput(name: string): string[] {
  return returnStage.paintThemes.filter((themeName) => {
    return name !== "dense" || !themeName.includes("studio");
  });
}
