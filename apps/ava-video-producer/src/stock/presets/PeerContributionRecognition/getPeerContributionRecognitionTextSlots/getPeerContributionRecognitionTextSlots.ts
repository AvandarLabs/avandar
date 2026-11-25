import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  RECOGNITION_ITEM,
  createRecognitionNeighbor,
  getPeerRecognitionTimelineFromTheme,
  getRecognitionSlotDiagnostic,
  getRecognitionThemeMetrics,
  type RecognitionFramePose,
} from "../PeerContributionRecognitionTextGeometry";
import {
  getRecognitionAcknowledgmentSlot,
  getRecognitionContributionSlots,
  type RecognitionBuildContext,
  type RecognitionSlotSpec,
} from "./getRecognitionCardSlots";
import { getRecognitionClearanceRelations } from "./getRecognitionClearanceRelations";
import { getRecognitionObstacleBoxes } from "./getRecognitionObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PeerContributionRecognition.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _isAlwaysVisible(): boolean {
  return true;
}

function _isNamesVisible(pose: Readonly<RecognitionFramePose>): boolean {
  return pose.namesVisible;
}

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<RecognitionSlotSpec>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      RECOGNITION_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
  };
}

function _createClearedSlot(
  context: Readonly<RecognitionBuildContext>,
  spec: Readonly<RecognitionSlotSpec>,
): WrappedTextSlot {
  const baseSlot = _createBaseSlot(context.theme, spec);
  const motionKinds = spec.motionKinds ?? ["travel", "reveal"];
  const motionToken = motionKinds.includes("travel")
    ? "motion.travel.easing"
    : "motion.reveal.easing";
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles: getRecognitionObstacleBoxes({
        input: context.input,
        timeline: context.timeline,
        metrics: context.metrics,
        isSlotVisible: spec.isSlotVisible,
        includeAcknowledgmentBox: true,
      }),
    }),
    ...getRecognitionSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: spec.boxNeighborId
        ? createRecognitionNeighbor(spec.boxNeighborId, "sketch.box")
        : undefined,
      shapeNeighbor: spec.shapeNeighborId
        ? createRecognitionNeighbor(spec.shapeNeighborId, "sketch.shape")
        : undefined,
      motionNeighbor: spec.motionNeighborId
        ? createRecognitionNeighbor(spec.motionNeighborId, motionToken)
        : undefined,
      motionKinds,
    }),
  };
}

function _buildPeopleSlots(
  context: Readonly<RecognitionBuildContext>,
): WrappedTextSlot[] {
  const { people } = context.input;
  return [
    _createClearedSlot(context, {
      slotId: "people.contributor",
      fieldPath: ["people", "contributor"],
      text: people.contributor,
      x: 60,
      y: 420,
      width: 200,
      fontSize: 20,
      maxLines: 4,
      isSlotVisible: _isNamesVisible,
      shapeNeighborId: "exchange.anchor",
      motionNeighborId: "exchange.arm",
      motionKinds: ["travel", "reveal"],
    }),
    _createClearedSlot(context, {
      slotId: "people.colleague",
      fieldPath: ["people", "colleague"],
      text: people.colleague,
      x: 720,
      y: 420,
      width: 180,
      fontSize: 20,
      maxLines: 4,
      isSlotVisible: _isNamesVisible,
      shapeNeighborId: "exchange.arm",
      motionNeighborId: "exchange.arm",
      motionKinds: ["travel", "reveal"],
    }),
  ];
}

/**
 * Declares every painted text slot for `peer-contribution-recognition` in
 * authored viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getPeerContributionRecognitionTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const context: RecognitionBuildContext = {
    input,
    theme,
    timeline: getPeerRecognitionTimelineFromTheme(input, theme),
    metrics: getRecognitionThemeMetrics(theme),
  };
  const declared: TextSlot[] = [
    _createClearedSlot(context, {
      slotId: "exampleLabel",
      fieldPath: ["exampleLabel"],
      text: input.exampleLabel,
      x: 60,
      y: 560,
      width: 840,
      fontSize: 14,
      maxLines: 2,
      isSlotVisible: _isAlwaysVisible,
    }),
    ..._buildPeopleSlots(context),
    getRecognitionAcknowledgmentSlot(context),
    ...getRecognitionContributionSlots({
      context,
      createClearedSlot: _createClearedSlot,
    }),
  ];
  return [
    ...withStockTextClearance(
      declared,
      getRecognitionClearanceRelations(input),
    ),
  ];
}
