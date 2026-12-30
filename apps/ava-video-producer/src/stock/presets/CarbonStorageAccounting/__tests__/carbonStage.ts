import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { CarbonStorageAccounting } from "../CarbonStorageAccounting";
import {
  allReleasedInput,
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  fractionalNegativeInput,
  MINIMUM_INPUT,
} from "../CarbonStorageAccounting.fixtures";
import { inputSchema, type Input } from "../CarbonStorageAccounting.schema";

/** Draws the preset under every theme its tests use. */
export const carbonStage = makeCardStage<Input>({
  presetId: "carbon-storage-accounting",
  Preset: CarbonStorageAccounting,
  inputSchema,
  typeSteps: ["3xs", "xs"],
});

/** Inputs by what each one shows. */
export const CARBON_INPUTS = {
  /** 12 captured, 1 released, 11 stored, and 9 after the operations. */
  default: DEFAULT_INPUT,
  /** The least there can be, all of it stored. */
  minimum: MINIMUM_INPUT,
  /** Long numbers and names in three rows. */
  dense: DENSE_INPUT,
  /** Nothing stored, three rows, and a vessel over the ground. */
  changed: CHANGED_INPUT,
  /** Everything comes out again, and no net result is asked for. */
  allReleased: allReleasedInput,
  /** Long numbers under zero. */
  fractionalNegative: fractionalNegativeInput,
  /** The operations outweigh what is stored. */
  negativeNet: {
    ...DEFAULT_INPUT,
    operatingEmissions: [
      { ...DEFAULT_INPUT.operatingEmissions[0], tonnesCO2e: 12 },
    ],
  },
  /** Amounts whose sums are not exact in binary numbers. */
  decimals: {
    ...DEFAULT_INPUT,
    capture: { capturedTonnesCO2: 12.3, releasedTonnesCO2: 1.1 },
    operatingEmissions: [0.1, 0.2].map((tonnesCO2e, index) => {
      return {
        ...DEFAULT_INPUT.operatingEmissions[0],
        id: `source-${index}`,
        tonnesCO2e,
      };
    }),
  },
  /** Too little is stored for a pipe or a fill that can be seen. */
  tinyStored: {
    ...DEFAULT_INPUT,
    capture: { capturedTonnesCO2: 1000, releasedTonnesCO2: 999.9999999 },
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const CARBON_INPUT_NAMES = Object.keys(CARBON_INPUTS) as ReadonlyArray<
  keyof typeof CARBON_INPUTS
>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawCarbon({
  input = CARBON_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return carbonStage.draw({ input, ...shot });
}

/** Everything painted under one mark. */
export function getMarkedInk({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[name] !== undefined;
  });
}

/** The box around everything painted under one mark. */
export function getMarkedBox(
  options: Readonly<{ markup: string; name: string }>,
): Box | undefined {
  return getUnion(getMarkedInk(options));
}
