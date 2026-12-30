import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { EqualCountUnequalVolume } from "../EqualCountUnequalVolume";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../EqualCountUnequalVolume.fixtures";
import { inputSchema, type Input } from "../EqualCountUnequalVolume.schema";

/** Draws the preset under every theme its tests use. */
export const volumeStage = makeCardStage<Input>({
  presetId: "equal-count-unequal-volume",
  Preset: EqualCountUnequalVolume,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

/** Inputs by the story each one tells. */
export const VOLUME_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: MINIMUM_INPUT,
  dense: DENSE_INPUT,
  changed: CHANGED_INPUT,
  noGuides: { ...DEFAULT_INPUT, showCountGuides: false },
  noSizes: { ...DEFAULT_INPUT, showItemSizes: false },
  /** The larger total reaches the end of the scale, in long numbers. */
  full: {
    ...DENSE_INPUT,
    measure: {
      ...DENSE_INPUT.measure,
      displayUnit: "KiB",
      scaleMaximumBytes: 30000000,
    },
  },
} satisfies Record<string, Input>;
