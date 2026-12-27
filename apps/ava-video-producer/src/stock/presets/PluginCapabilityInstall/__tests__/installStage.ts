import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { PluginCapabilityInstall } from "../PluginCapabilityInstall";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../PluginCapabilityInstall.fixtures";
import { inputSchema, type Input } from "../PluginCapabilityInstall.schema";

/** Draws the preset under every theme its tests use. */
export const installStage = makeCardStage<Input>({
  presetId: "plugin-capability-install",
  Preset: PluginCapabilityInstall,
  inputSchema,
  typeSteps: ["3xs", "xs", "xl"],
});

const DEFERRED: Input["installation"] = {
  choice: "defer",
  decisionLabel: "Team defers installation",
};

/** Inputs by the story each one tells. */
export const INSTALL_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: MINIMUM_INPUT,
  dense: DENSE_INPUT,
  changed: CHANGED_INPUT,
  /** The default, but the tool is not installed. */
  deferred: { ...DEFAULT_INPUT, installation: DEFERRED },
  denseDeferred: {
    ...DENSE_INPUT,
    installation: { ...DENSE_INPUT.installation, choice: "defer" },
  },
  hiddenIds: { ...DEFAULT_INPUT, showRecordIds: false },
  /** Eight rows spread over three categories with ordinary names. */
  mixed: {
    ...DEFAULT_INPUT,
    records: [2, 0, 1, 1, 2, 0, 1, 1].map((category, index) => {
      return {
        id: `demo-${index + 1}`,
        categoryId: ["book", "tool", "game"][category],
      };
    }),
    categories: [
      ...DEFAULT_INPUT.categories,
      { id: "game", label: "Board games" },
    ],
  },
} satisfies Record<string, Input>;
