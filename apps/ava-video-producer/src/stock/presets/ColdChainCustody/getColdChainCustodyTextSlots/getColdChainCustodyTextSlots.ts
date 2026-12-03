import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  COLD_CHAIN_CUSTODY_ITEM,
  getColdChainTimelineFromTheme,
} from "../ColdChainCustodyTextGeometry";
import { clearColdChainTextSlots } from "./clearColdChainTextSlots";
import { getColdChainClearanceRelations } from "./getColdChainClearanceRelations";
import {
  getColdChainLegendSlots,
  type ColdChainSlotBuildContext,
} from "./getColdChainLegendSlots";
import { getColdChainObstaclesForPose } from "./getColdChainObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ColdChainCustody.schema";

function _createHeaderAndStopSlots(
  context: ColdChainSlotBuildContext,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const headers: WrappedTextSlot[] = [
    getStockLabelSlot(
      theme,
      COLD_CHAIN_CUSTODY_ITEM,
      ["sceneLabel"],
      input.sceneLabel,
      32,
      30,
      700,
      12,
      3,
    ),
    getStockLabelSlot(
      theme,
      COLD_CHAIN_CUSTODY_ITEM,
      ["copy", "schematic"],
      input.copy.schematic,
      32,
      55,
      650,
      12,
      3,
    ),
  ];
  const stops = input.stops.map((stop, index): WrappedTextSlot => {
    return getStockLabelSlot(
      theme,
      COLD_CHAIN_CUSTODY_ITEM,
      ["stops", index, "label"],
      stop.label,
      200 + index * 230,
      100,
      220,
      12,
      3,
    );
  });
  return [...headers, ...stops];
}

function _createCrateSlots(
  context: ColdChainSlotBuildContext,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return input.crates.flatMap((crate, index): WrappedTextSlot[] => {
    const laneY = 165 + index * 50;
    const labelSlot = getStockLabelSlot(
      theme,
      COLD_CHAIN_CUSTODY_ITEM,
      ["crates", index, "label"],
      crate.label,
      32,
      laneY - 5,
      190,
      12,
      3,
    );
    if (!input.showIdentityRibbon) {
      return [labelSlot];
    }
    return [
      labelSlot,
      getStockLabelSlot(
        theme,
        COLD_CHAIN_CUSTODY_ITEM,
        ["crates", index, "id"],
        crate.id,
        22,
        -5,
        185,
        12,
        2,
      ),
    ];
  });
}

/**
 * Declares every mounted heading, stop, crate, moving identity ribbon, legend,
 * and total text slot for `cold-chain-custody` with post-clearance obstacle
 * checks and differential attribution.
 */
export function getColdChainCustodyTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getColdChainTimelineFromTheme(input, theme);
  const poseObstacles = timeline.map((pose) => {
    return {
      pose,
      obstacles: getColdChainObstaclesForPose({ input, theme, pose }),
    };
  });
  const context: ColdChainSlotBuildContext = { input, theme, poseObstacles };
  const baseSlots = [
    ..._createHeaderAndStopSlots(context),
    ..._createCrateSlots(context),
    ...getColdChainLegendSlots(context),
  ];
  const cleared = withStockTextClearance(
    baseSlots,
    getColdChainClearanceRelations(input),
  );
  return clearColdChainTextSlots(cleared, context);
}
