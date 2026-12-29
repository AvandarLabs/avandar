import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { WorkspaceCapacityExtension } from "../WorkspaceCapacityExtension";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../WorkspaceCapacityExtension.fixtures";
import { inputSchema, type Input } from "../WorkspaceCapacityExtension.schema";

/** Draws the preset under every theme its tests use. */
export const capacityStage = makeCardStage<Input>({
  presetId: "workspace-capacity-extension",
  Preset: WorkspaceCapacityExtension,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

/** Inputs by the story each one tells. */
export const CAPACITY_INPUTS = {
  default: DEFAULT_INPUT,
  dense: DENSE_INPUT,
  keep: CHANGED_INPUT,
  keepWithNames: { ...CHANGED_INPUT, showResourceLabels: true },
  minimum: MINIMUM_INPUT,
  /** One place, one more, and the longest words beside a single tab. */
  narrow: {
    ...DENSE_INPUT,
    existingResources: DENSE_INPUT.existingResources.slice(0, 1),
    requestedResources: DENSE_INPUT.requestedResources.slice(0, 1),
    allowances: {
      currentAllowance: {
        ...DENSE_INPUT.allowances.currentAllowance,
        limit: 1,
      },
      expandedAllowance: {
        ...DENSE_INPUT.allowances.expandedAllowance,
        limit: 2,
      },
    },
  },
  /** Two of three places are taken, and one stays free at the end. */
  freePlace: {
    ...DEFAULT_INPUT,
    existingResources: DEFAULT_INPUT.existingResources.slice(0, 2),
  },
  hiddenNames: { ...DEFAULT_INPUT, showResourceLabels: false },
} satisfies Record<string, Input>;
