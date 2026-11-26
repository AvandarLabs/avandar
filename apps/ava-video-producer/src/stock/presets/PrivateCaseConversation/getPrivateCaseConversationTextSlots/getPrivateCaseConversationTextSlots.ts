import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  PRIVATE_CASE_ITEM,
  createPrivateCaseNeighbor,
  getPrivateCaseSlotDiagnostic,
  getPrivateCaseThemeMetrics,
  getPrivateCaseTimelineFromTheme,
  type PrivateCaseFramePose,
  type PrivateCaseMotionKind,
  type PrivateCaseObstacle,
  type PrivateCaseSlotDiagnostic,
  type PrivateCaseThemeMetrics,
} from "../PrivateCaseConversationTextGeometry";
import {
  clearPrivateCaseObstacleBands,
  doesPrivateCaseCategoryContribute,
} from "./clearPrivateCaseObstacleBands";
import { getPrivateCaseClearanceRelations } from "./getPrivateCaseClearanceRelations";
import { getPrivateCaseObstaclesForPose } from "./getPrivateCaseObstaclesForPose";
import {
  applyPrivateCaseRoomBounds,
  getPrivateCasePoseCanvasBase,
} from "./getPrivateCaseRoomBounds";
import {
  getPrivateCaseSlotSpecs,
  type PrivateCaseSlotSpec,
} from "./getPrivateCaseSlotSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PrivateCaseConversation.schema";

type PrivateCaseClearContext = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly PrivateCaseFramePose[];
  metrics: Readonly<PrivateCaseThemeMetrics>;
}>;

type PrivateCaseDiagContext = Readonly<{
  slot: WrappedTextSlot;
  spec: Readonly<PrivateCaseSlotSpec>;
  context: PrivateCaseClearContext;
  bands: ReturnType<typeof getStockSlotLineBounds>;
  poseCanvasBase: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly PrivateCaseObstacle[];
}>;

const MOTION_KINDS: readonly PrivateCaseMotionKind[] = [
  "travel",
  "entrance",
  "reveal",
];

function _matchesCategory(
  diag: PrivateCaseDiagContext,
  predicate: (item: PrivateCaseObstacle) => boolean,
  includeRoomBounds: boolean,
): boolean {
  const cleared = clearPrivateCaseObstacleBands(
    diag.bands,
    diag.poseCanvasBase,
    diag.obstacles.filter(predicate),
  );
  const categoryRect = includeRoomBounds
    ? applyPrivateCaseRoomBounds(
        diag.slot,
        cleared,
        diag.spec.container,
        diag.context.metrics,
      )
    : cleared;
  return doesPrivateCaseCategoryContribute(
    diag.poseCanvasBase,
    diag.allRect,
    categoryRect,
  );
}

function _getActiveMotions(
  diag: PrivateCaseDiagContext,
): PrivateCaseMotionKind[] {
  const { spec, context } = diag;
  const active = MOTION_KINDS.filter((kind) => {
    const includeWaiting =
      kind === "reveal" &&
      !context.input.showWaitingSupporter &&
      spec.container === "waiting";
    return _matchesCategory(
      diag,
      (item) => {
        return item.motions.some((motion) => {
          return motion === kind;
        });
      },
      includeWaiting,
    );
  });
  return [...new Set([...spec.ownMotions, ...active])];
}

function _getSlotDiagnostic(
  diag: PrivateCaseDiagContext,
): PrivateCaseSlotDiagnostic | undefined {
  const { slot, spec, context } = diag;
  const hasBox =
    context.theme.semantic.sketch.box.roughness > 0 &&
    _matchesCategory(
      diag,
      (item) => {
        return item.kind === "box";
      },
      spec.container !== "none",
    );
  const hasShape =
    context.theme.semantic.sketch.shape.roughness > 0 &&
    _matchesCategory(
      diag,
      (item) => {
        return item.kind === "shape";
      },
      false,
    );
  const motionKinds = _getActiveMotions(diag);
  return getPrivateCaseSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: hasBox
      ? createPrivateCaseNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createPrivateCaseNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createPrivateCaseNeighbor(
            slot.slotId,
            `motion.${motionKinds[0]}.easing`,
          )
        : undefined,
  });
}

function _getObstaclesForVisiblePoses(
  spec: Readonly<PrivateCaseSlotSpec>,
  visiblePoses: readonly PrivateCaseFramePose[],
  context: PrivateCaseClearContext,
): PrivateCaseObstacle[] {
  return visiblePoses.flatMap((pose) => {
    const deltaX =
      spec.container === "supporter-transit"
        ? pose.supporterX - 105 - spec.x
        : 0;
    return getPrivateCaseObstaclesForPose(
      context.input,
      pose,
      context.metrics,
      deltaX,
    );
  });
}

function _getVisiblePoses(
  spec: Readonly<PrivateCaseSlotSpec>,
  context: PrivateCaseClearContext,
): readonly PrivateCaseFramePose[] {
  return spec.requiresWaitingVisible
    ? context.timeline.filter((pose) => {
        return pose.waitingOpacity > 0;
      })
    : context.timeline;
}

function _clampRect(rect: Readonly<StockTextRectangle>): StockTextRectangle {
  return getIntersectedStockBounds(rect, rect);
}

function _clearOneSlot(
  slot: WrappedTextSlot,
  spec: Readonly<PrivateCaseSlotSpec>,
  context: PrivateCaseClearContext,
): WrappedTextSlot {
  const visiblePoses = _getVisiblePoses(spec, context);
  const poseCanvasBase = getPrivateCasePoseCanvasBase(
    slot.availableBounds ?? STOCK_TEXT_CANVAS,
    spec,
    visiblePoses,
  );
  if (slot.text.trim().length === 0) {
    return { ...slot, availableBounds: _clampRect(poseCanvasBase) };
  }
  const bands = getStockSlotLineBounds(slot);
  const obstacles = _getObstaclesForVisiblePoses(spec, visiblePoses, context);
  const cleared = clearPrivateCaseObstacleBands(
    bands,
    poseCanvasBase,
    obstacles,
  );
  const allRect = applyPrivateCaseRoomBounds(
    slot,
    cleared,
    spec.container,
    context.metrics,
  );
  const diag: PrivateCaseDiagContext = {
    slot,
    spec,
    context,
    bands,
    poseCanvasBase,
    allRect,
    obstacles,
  };
  return {
    ...slot,
    availableBounds: _clampRect(allRect),
    ..._getSlotDiagnostic(diag),
  };
}

/**
 * Declares header, room, acknowledgement, and participant label slots for
 * `private-case-conversation`, checking moving supporter transit and rounded
 * room boundaries across all 180 frames.
 */
export function getPrivateCaseConversationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: PrivateCaseClearContext = {
    input,
    theme,
    timeline: getPrivateCaseTimelineFromTheme(input, theme),
    metrics: getPrivateCaseThemeMetrics(theme),
  };
  const specs = getPrivateCaseSlotSpecs(input);
  const baseSlots = specs.map((spec) => {
    return getStockLabelSlot(
      theme,
      PRIVATE_CASE_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    );
  });
  return withStockTextClearance(
    baseSlots,
    getPrivateCaseClearanceRelations(input),
  ).map((slot, index) => {
    return _clearOneSlot(slot as WrappedTextSlot, specs[index], context);
  });
}
