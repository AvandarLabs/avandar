import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { StreetShadeInstallation } from "../StreetShadeInstallation";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  fixtures,
} from "../StreetShadeInstallation.fixtures";
import { inputSchema, type Input } from "../StreetShadeInstallation.schema";

/** Draws the preset under every theme its tests use. */
export const shadeStage = makeCardStage<Input>({
  presetId: "street-shade-installation",
  Preset: StreetShadeInstallation,
  inputSchema,
  typeSteps: ["3xs", "xs"],
});

function _getFixture(id: string): Input {
  const { input } = fixtures.find(propEq("id", id))!;
  return input;
}

const DENSE = _getFixture("dense");

/** Inputs by what each one shows. */
export const SHADE_INPUTS = {
  /** Two sites, 20 shaded of 100 each, and 30 more proposed for each. */
  default: DEFAULT_INPUT,
  /** One small site that is all shade, and nothing added. */
  minimum: _getFixture("minimum"),
  /** Four proposals side by side in one of four sites. */
  dense: DENSE,
  /** 60 and 30 more, installed. */
  changed: CHANGED_INPUT,
  /** The dense input, installed. */
  concentrated: _getFixture("installed-concentrated"),
  /** Two named installations without any area, and no total. */
  zeroAdded: _getFixture("zero-added"),
  /** Four sites of different sizes, each with a long name and its own shade. */
  spread: {
    ...DENSE,
    zones: DENSE.zones.map((zone) => {
      return { ...zone, existingShadeM2: 50 };
    }),
    installations: DENSE.installations.map((item, index) => {
      return { ...item, zoneId: `zone-${index}`, addedShadeM2: 40 };
    }),
  },
  /** Nothing is added first in a site, and little after it. */
  zeroFirst: {
    ...DEFAULT_INPUT,
    installations: DEFAULT_INPUT.installations.map((item, index) => {
      return { ...item, zoneId: "stop", addedShadeM2: index * 0.5 };
    }),
  },
  /** A site that is all shade in the end, in amounts that are not exact. */
  allShaded: {
    ...DEFAULT_INPUT,
    zones: [
      { ...DEFAULT_INPUT.zones[0], areaM2: 30.1, existingShadeM2: 10.2 },
      { ...DEFAULT_INPUT.zones[1], areaM2: 0.3, existingShadeM2: 0.1 },
    ],
    installations: [
      { ...DEFAULT_INPUT.installations[0], addedShadeM2: 19.9 },
      { ...DEFAULT_INPUT.installations[1], addedShadeM2: 0 },
    ],
  },
  /** New shade at the far end of the first bar, and in the middle of both. */
  lateStrips: {
    ...DEFAULT_INPUT,
    zones: [
      { ...DEFAULT_INPUT.zones[0], existingShadeM2: 90 },
      { ...DEFAULT_INPUT.zones[1], existingShadeM2: 55 },
    ],
    installations: DEFAULT_INPUT.installations.map((item) => {
      return { ...item, addedShadeM2: 10 };
    }),
  },
  /** Amounts with as many digits as a sum can have. */
  longNumbers: {
    ...DEFAULT_INPUT,
    zones: [
      { ...DEFAULT_INPUT.zones[0], areaM2: 9999.7, existingShadeM2: 1234.1 },
      { ...DEFAULT_INPUT.zones[1], areaM2: 1e-5, existingShadeM2: 1e-7 },
    ],
    installations: [
      { ...DEFAULT_INPUT.installations[0], addedShadeM2: 1111.2 },
      { ...DEFAULT_INPUT.installations[1], addedShadeM2: 2.3e-7 },
    ],
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const SHADE_INPUT_NAMES = Object.keys(SHADE_INPUTS) as ReadonlyArray<
  keyof typeof SHADE_INPUTS
>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawShade({
  input = SHADE_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return shadeStage.draw({ input, ...shot });
}

/** Everything painted under one mark, or under one value of it. */
export function getMarkedInk({
  markup,
  name,
  value,
}: Readonly<{ markup: string; name: string; value?: number }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === String(value);
  });
}
