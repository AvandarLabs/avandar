import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getPluginInstallThemeMetrics,
  getPluginInstallTimelineFromTheme,
} from "../PluginCapabilityInstallTextGeometry";
import { getPluginInstallCategorySlots } from "./getPluginInstallCategorySlots";
import { getPluginInstallClearanceRelations } from "./getPluginInstallClearanceRelations";
import { getPluginInstallRecordSlots } from "./getPluginInstallRecordSlots";
import {
  createClearedPluginInstallSlot,
  getPluginInstallUtilitySlots,
  type PluginInstallBuildContext,
  type PluginInstallSlotSpec,
} from "./getPluginInstallUtilitySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PluginCapabilityInstall.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _isAlwaysVisible(): boolean {
  return true;
}

function _getUpperHeadingSpecs(
  input: Readonly<Input>,
): PluginInstallSlotSpec[] {
  return [
    {
      slotId: "copy.workspace",
      fieldPath: ["copy", "workspace"],
      text: input.copy.workspace,
      x: 55,
      y: 44,
      width: 840,
      fontSize: 18,
      maxLines: 2,
      isSlotVisible: _isAlwaysVisible,
      boxNeighborId: "utility.body",
      motionNeighborId: "utility.body",
      motionKinds: ["travel", "reveal"],
    },
    {
      slotId: "copy.records",
      fieldPath: ["copy", "records"],
      text: input.copy.records,
      x: 55,
      y: 92,
      width: 390,
      fontSize: 12,
      maxLines: 3,
      isSlotVisible: _isAlwaysVisible,
    },
  ];
}

function _getLowerStaticSpecs(input: Readonly<Input>): PluginInstallSlotSpec[] {
  const isInstall = input.installation.choice === "install";
  return [
    {
      slotId: "utility.fieldLabel",
      fieldPath: ["utility", "fieldLabel"],
      text: input.utility.fieldLabel,
      x: 55,
      y: 136,
      width: 390,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
      boxNeighborId: "records.0.card",
      motionNeighborId: isInstall ? "counting.stencil" : undefined,
      motionKinds: ["reveal"],
    },
    {
      slotId: "copy.example",
      fieldPath: ["copy", "example"],
      text: input.copy.example,
      x: 55,
      y: 586,
      width: 840,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
    },
  ];
}

/**
 * Declares every painted text slot for `plugin-capability-install` in authored
 * viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getPluginCapabilityInstallTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const context: PluginInstallBuildContext = {
    input,
    theme,
    timeline: getPluginInstallTimelineFromTheme(input, theme),
    metrics: getPluginInstallThemeMetrics(theme),
  };
  const staticSpecs = [
    ..._getUpperHeadingSpecs(input),
    ..._getLowerStaticSpecs(input),
  ];
  const declared: TextSlot[] = [
    ...staticSpecs.map((spec) => {
      return createClearedPluginInstallSlot(context, spec);
    }),
    ...getPluginInstallRecordSlots(context),
    ...getPluginInstallUtilitySlots(context),
    ...getPluginInstallCategorySlots(context),
  ];
  return [
    ...withStockTextClearance(
      declared,
      getPluginInstallClearanceRelations(input),
    ),
  ];
}
