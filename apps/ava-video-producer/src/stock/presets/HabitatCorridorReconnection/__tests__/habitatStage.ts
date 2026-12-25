import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { HabitatCorridorReconnection } from "../HabitatCorridorReconnection";
import {
  changedInput,
  DEFAULT_INPUT,
  fixtures,
} from "../HabitatCorridorReconnection.fixtures";
import { inputSchema, type Input } from "../HabitatCorridorReconnection.schema";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme its tests use. */
export const habitatStage = makeCardStage<Input>({
  presetId: "habitat-corridor-reconnection",
  Preset: HabitatCorridorReconnection,
  inputSchema,
  typeSteps: ["3xs", "md"],
});

function _getFixture(id: string): Input {
  return fixtures.find((fixture) => {
    return fixture.id === id;
  })!.input;
}

/** The longest names, in letters that every font of the themes has. */
const LONG = {
  name: "Wetland beside a north field",
  patch: "Wetland by a north field",
};

/** Inputs by what each one shows. */
export const HABITAT_INPUTS = {
  /** 200 by 20 m from west to east, proposed: 7 of 20 ha become 7.4. */
  default: DEFAULT_INPUT,
  /** The same strip built, with something that travels along it. */
  implementedRoute: {
    ...DEFAULT_INPUT,
    decision: { ...DEFAULT_INPUT.decision, stage: "implemented" },
    showIllustrativeTraversal: true,
  },
  /** 250 by 40 m from east to west, proposed, with a traveler. */
  changed: changedInput,
  dense: _getFixture("dense"),
  /** All of the other land goes into the strip. */
  zeroOther: _getFixture("zero-other-land"),
  /** No names, no size to speak of, and no land balance. */
  minimum: _getFixture("empty-endpoint-traversal"),
  /** Patches and a strip that are next to nothing in a large region. */
  tinyPatches: {
    ...DEFAULT_INPUT,
    patches: DEFAULT_INPUT.patches.map((patch) => {
      return { ...patch, areaHa: 0.001 };
    }),
    corridor: { ...DEFAULT_INPUT.corridor, lengthM: 3.5, widthM: 0.7 },
    landBoundaryHa: 100000,
  },
  /** The largest amounts, with long names, against the usual direction. */
  largest: {
    ...changedInput,
    patches: DEFAULT_INPUT.patches.map((patch) => {
      return { ...patch, label: LONG.patch, areaHa: 9999.75 };
    }),
    corridor: {
      ...changedInput.corridor,
      label: "Strip of trees and a low bridge.",
      lengthM: 9999.5,
      widthM: 9999.5,
    },
    landBoundaryHa: 100000,
    decision: {
      actorLabel: "Office for the land of all people.",
      actionLabel: "Set the strip of land for animals.",
      stage: "implemented",
    },
    copy: {
      map: LONG.name,
      barrier: LONG.name,
      crossing: LONG.name,
      habitat: LONG.name,
      otherLand: LONG.name,
      proposal: LONG.name,
      implemented: LONG.name,
      traversal: LONG.name,
      areaUnit: "hectares",
      lengthUnit: "meters..",
      disclaimer: "An invented plan. It says nothing of any real animals.",
    },
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const HABITAT_INPUT_NAMES = Object.keys(HABITAT_INPUTS) as ReadonlyArray<
  keyof typeof HABITAT_INPUTS
>;

/** One frame, of the default input under Classic unless named. */
export type Shot = Readonly<{
  frame: number;
  input?: Input;
  themeName?: string;
}>;

/** Draws one frame. */
export function drawHabitat({
  input = HABITAT_INPUTS.default,
  ...shot
}: Shot): string {
  return habitatStage.draw({ input, ...shot });
}

/** The texts of a frame. */
export function listTexts(shot: Shot): string[] {
  return getWordsFromMarkup(drawHabitat(shot)).map(({ label }) => {
    return label;
  });
}

/** The box around a text, or undefined while it is not painted. */
export function getWord(markup: string, label: string): Word | undefined {
  return getWordsFromMarkup(markup).find((word) => {
    return word.label === label;
  });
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

/** The points the strip has been laid through, or none before it starts. */
export function getRoute(markup: string): Array<{ x: number; y: number }> {
  const [, path = ""] = markup.match(/data-corridor-route="([^"]*)"/) ?? [];
  return Array.from(
    path.matchAll(/[ML] ?(-?[\d.e-]+) (-?[\d.e-]+)/g),
    ([, x, y]) => {
      return { x: Number(x), y: Number(y) };
    },
  );
}

/** The dense input holds characters that the studio fonts do not have. */
export function getPaintThemesForInput(name: string): string[] {
  return habitatStage.paintThemes.filter((themeName) => {
    return (
      !["dense", "minimum"].includes(name) || !themeName.includes("studio")
    );
  });
}
