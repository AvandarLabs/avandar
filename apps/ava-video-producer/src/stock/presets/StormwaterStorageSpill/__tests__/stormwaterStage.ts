import { propEq } from "@avandar/utils";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { StormwaterStorageSpill } from "../StormwaterStorageSpill";
import { DEFAULT_INPUT, fixtures } from "../StormwaterStorageSpill.fixtures";
import { inputSchema, type Input } from "../StormwaterStorageSpill.schema";

/** Draws the preset under every theme its tests use. */
export const stormwaterStage = makeCardStage<Input>({
  presetId: "stormwater-storage-spill",
  Preset: StormwaterStorageSpill,
  inputSchema,
  typeSteps: ["3xs", "md"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const LONG_NAME = "Runoff from the north car park";

/** Inputs by what each one shows. */
export const STORMWATER_INPUTS = {
  /** 120 in: 20 infiltrated, 40 held, 50 discharged, 10 over the crest. */
  default: DEFAULT_INPUT,
  /** Nothing is held back, so 50 leave at the level of the floor, left. */
  changed: _getFixture("changed"),
  /** The basin fills to the crest, and nothing is left to spill. */
  justFull: {
    ...DEFAULT_INPUT,
    event: { ...DEFAULT_INPUT.event, incomingM3: 110 },
  },
  /** The same with the capacity raised to what is left. */
  noOverflow: _getFixture("no-overflow"),
  /** 50 of 60 are held, so the water stays under the rule. */
  belowRule: { ...DEFAULT_INPUT, detentionCapacityM3: 60 },
  /** The basin could hold ten times the event. */
  largeBasin: { ...DEFAULT_INPUT, detentionCapacityM3: 1200 },
  overflowOnly: _getFixture("overflow-only"),
  /** 0.01 over a full basin, which binary numbers do not add up to. */
  tinyOverflow: {
    ...DEFAULT_INPUT,
    event: { ...DEFAULT_INPUT.event, incomingM3: 110.01 },
  },
  allInfiltrated: _getFixture("all-infiltrated"),
  allDischarged: _getFixture("all-discharged"),
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  leftHidden: _getFixture("left-hidden"),
  /** The crest close to the bank, with the spill on the left. */
  highCrestLeft: {
    ...DEFAULT_INPUT,
    event: { incomingM3: 100, infiltratedM3: 0, dischargedM3: 0 },
    detentionCapacityM3: 97,
    overflowSide: "left",
  },
  /** Long fractions with the longest unit, and names on several lines. */
  largest: {
    ...DEFAULT_INPUT,
    event: {
      incomingM3: 9999.99,
      infiltratedM3: 2222.22,
      dischargedM3: 3333.33,
    },
    detentionCapacityM3: 1111.11,
    copy: {
      ...DEFAULT_INPUT.copy,
      inflow: LONG_NAME,
      infiltration: LONG_NAME,
      discharge: LONG_NAME,
      detained: LONG_NAME,
      overflow: LONG_NAME,
      capacity: LONG_NAME,
      unit: "WWWWWWWW",
    },
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const STORMWATER_INPUT_NAMES = Object.keys(
  STORMWATER_INPUTS,
) as ReadonlyArray<keyof typeof STORMWATER_INPUTS>;

/** The inputs that leave nothing to spill. */
export const DRY_CREST_INPUT_NAMES = [
  "justFull",
  "noOverflow",
  "belowRule",
  "largeBasin",
  "allInfiltrated",
  "allDischarged",
] as const;

/** The y of the basin's floor. */
export const FLOOR = 380;

/** Every whole frame. */
export const ALL_FRAMES = Array.from({ length: 180 }, (_, frame) => {
  return frame;
});

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawStormwater({
  input = STORMWATER_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return stormwaterStage.draw({ input, ...shot });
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

/** Everything a frame paints under one mark, as one box. */
export function getMark({
  name,
  value,
  ...shot
}: Readonly<Shot & Readonly<{ name: string; value?: string }>>):
  | Box
  | undefined {
  return getUnion(getMarkedInk({ markup: drawStormwater(shot), name, value }));
}

/** Every word and figure a frame shows, without the numbers in the keys. */
export function listLabels(shot: Readonly<Shot>): string[] {
  const markup = drawStormwater(shot).replaceAll(
    /<g data-water-key="[^"]*">.*?<\/g>/g,
    "",
  );
  return listWordOpacities(markup)
    .filter(({ opacity }) => {
      return opacity > 0;
    })
    .map(({ label }) => {
      return label;
    });
}

/** The y of the water's surface, or undefined while the basin is empty. */
export function getSurfaceY(shot: Readonly<Shot>): number | undefined {
  const [area] = getMarkedInk({
    markup: drawStormwater(shot),
    name: "data-water",
  });
  return area?.top;
}

/** The y of the capacity rule, which is also that of the crest. */
export function getRuleY(shot: Readonly<Shot>): number {
  const [rule] = getMarkedInk({
    markup: drawStormwater(shot),
    name: "data-lip",
  });
  return (rule.top + rule.bottom) / 2;
}
