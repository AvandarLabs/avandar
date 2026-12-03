import { propEq } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  REVISION_RESTORE_ITEM,
  createRevisionNeighbor,
  getRevisionSlotDiagnostic,
  getRevisionThemeMetrics,
  getRevisionTimelineFromTheme,
} from "../RevisionRestoreTextGeometry";
import {
  getRevisionCurrentLineSlots,
  getRevisionSavedCardSlots,
  getRevisionUnionLineBounds,
  type RevisionBuildContext,
} from "./getRevisionCardSlots";
import { getRevisionClearanceRelations } from "./getRevisionClearanceRelations";
import { getRevisionHeadingObstaclesForPose } from "./getRevisionObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RevisionRestore.schema";

function _finalizeHeadingSlot(
  theme: ResolvedVideoTheme,
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
  includeDrawerShape: boolean,
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getRevisionUnionLineBounds(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getRevisionSlotDiagnostic({
      theme,
      boxNeighbor: createRevisionNeighbor("document.frame", "sketch.box"),
      shapeNeighbor: includeDrawerShape
        ? createRevisionNeighbor("history.drawer", "sketch.shape")
        : undefined,
      motionNeighbor: createRevisionNeighbor(
        "restore.impression",
        "motion.travel.easing",
      ),
    }),
  };
}

function _createHeadingBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): [WrappedTextSlot, WrappedTextSlot, WrappedTextSlot] {
  return [
    getStockLabelSlot(
      theme,
      REVISION_RESTORE_ITEM,
      ["artifactLabel"],
      input.artifactLabel,
      40,
      60,
      880,
      24,
      2,
    ),
    {
      ...getStockLabelSlot(
        theme,
        REVISION_RESTORE_ITEM,
        ["statusLabels", "current"],
        input.statusLabels.current,
        270,
        108,
        420,
        16,
        2,
      ),
      envelopeTexts: [input.statusLabels.current, input.statusLabels.restored],
    },
    getStockLabelSlot(
      theme,
      REVISION_RESTORE_ITEM,
      ["statusLabels", "history"],
      input.statusLabels.history,
      40,
      370,
      880,
      16,
      1,
    ),
  ];
}

function _getHeadingSlots(
  context: Readonly<RevisionBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics, selectedIndex } = context;
  const obstacles = timeline.flatMap((pose) => {
    return getRevisionHeadingObstaclesForPose(
      input,
      pose,
      metrics,
      selectedIndex,
    );
  });
  const [artifactBase, statusBase, historyBase] = _createHeadingBaseSlots(
    input,
    theme,
  );
  return [
    _finalizeHeadingSlot(theme, artifactBase, obstacles, false),
    _finalizeHeadingSlot(theme, statusBase, obstacles, false),
    _finalizeHeadingSlot(theme, historyBase, obstacles, true),
  ];
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares heading, frame-invariant status and working document line, and saved
 * history card text slots for `revision-restore`.
 */
export function getRevisionRestoreTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const selectedIndex = input.revisions.findIndex(
    propEq("id", input.restoreRevisionId),
  );
  const context: RevisionBuildContext = {
    input,
    theme,
    timeline: getRevisionTimelineFromTheme(input, theme),
    metrics: getRevisionThemeMetrics(input, theme),
    selectedIndex,
  };
  const numCurrentLines = Math.max(
    input.revisions[input.revisions.length - 1].content.length,
    input.revisions[selectedIndex].content.length,
  );
  const slots = [
    ..._getHeadingSlots(context),
    ...getRevisionCurrentLineSlots(context),
    ...getRevisionSavedCardSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getRevisionClearanceRelations(input, numCurrentLines),
  ).map(_clampClearedSlot);
}
