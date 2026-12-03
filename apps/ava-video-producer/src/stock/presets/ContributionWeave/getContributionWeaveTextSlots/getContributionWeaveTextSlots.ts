import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CONTRIBUTION_WEAVE_ITEM,
  createWeaveNeighbor,
  getWeaveSlotDiagnostic,
  getWeaveThemeMetrics,
  getWeaveTimelineFromTheme,
  type WeaveFramePose,
  type WeaveThemeMetrics,
} from "../ContributionWeaveTextGeometry";
import { getWeaveClearanceRelations } from "./getWeaveClearanceRelations";
import { getWeaveObstaclesForPose } from "./getWeaveObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ContributionWeave.schema";

type WeaveBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly WeaveFramePose[];
  metrics: Readonly<WeaveThemeMetrics>;
};

function _finalizeSlot(
  context: Readonly<WeaveBuildContext>,
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
  includeBoxNeighbor: boolean,
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getWeaveSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: includeBoxNeighbor
        ? createWeaveNeighbor("loom.frame", "sketch.box")
        : undefined,
      motionNeighbor: createWeaveNeighbor(
        "weave.bands",
        "motion.travel.easing",
      ),
      motionKinds: ["entrance", "travel", "reveal"],
    }),
  };
}

function _getWarpSlots(
  context: Readonly<WeaveBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const numWarp = input.warp.length;
  return input.warp.map((contributor, index) => {
    const centerX = 400 + (index * 400) / (numWarp - 1);
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        CONTRIBUTION_WEAVE_ITEM,
        ["warp", index, "label"],
        contributor.label,
        centerX,
        88,
        190,
        12,
        3,
      ),
      anchor: "middle",
    };
    const obstacles = timeline
      .filter((pose) => {
        return pose.warpVisible[index];
      })
      .flatMap((pose) => {
        return getWeaveObstaclesForPose(input, pose, metrics);
      });
    return _finalizeSlot(context, baseSlot, obstacles, true);
  });
}

function _getWeftSlots(
  context: Readonly<WeaveBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const numWeft = input.weft.length;
  return input.weft.map((contributor, index) => {
    const rowY = 240 + (index * 180) / (numWeft - 1);
    const baseSlot = getStockLabelSlot(
      theme,
      CONTRIBUTION_WEAVE_ITEM,
      ["weft", index, "label"],
      contributor.label,
      40,
      rowY - 3,
      240,
      12,
      3,
    );
    const obstacles = timeline
      .filter((pose) => {
        return pose.weftVisible[index];
      })
      .flatMap((pose) => {
        return getWeaveObstaclesForPose(input, pose, metrics);
      });
    return _finalizeSlot(context, baseSlot, obstacles, true);
  });
}

function _getCaptionSlots(
  context: Readonly<WeaveBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.flatMap((pose) => {
    return getWeaveObstaclesForPose(input, pose, metrics);
  });
  const resultSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CONTRIBUTION_WEAVE_ITEM,
      ["copy", "result"],
      input.copy.result,
      480,
      535,
      850,
      18,
      2,
    ),
    anchor: "middle",
  };
  const exampleSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CONTRIBUTION_WEAVE_ITEM,
      ["copy", "example"],
      input.copy.example,
      480,
      580,
      850,
      12,
      2,
    ),
    anchor: "middle",
  };
  return [
    _finalizeSlot(context, resultSlot, obstacles, true),
    _finalizeSlot(context, exampleSlot, obstacles, false),
  ];
}

/**
 * Declares warp, weft, and bottom caption text slots for `contribution-weave`
 * when `showLabels` is enabled, or an empty list when labels are hidden.
 */
export function getContributionWeaveTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const context: WeaveBuildContext = {
    input,
    theme,
    timeline: getWeaveTimelineFromTheme(input, theme),
    metrics: getWeaveThemeMetrics(theme),
  };
  const slots = [
    ..._getWarpSlots(context),
    ..._getWeftSlots(context),
    ..._getCaptionSlots(context),
  ];
  return [...withStockTextClearance(slots, getWeaveClearanceRelations(input))];
}
