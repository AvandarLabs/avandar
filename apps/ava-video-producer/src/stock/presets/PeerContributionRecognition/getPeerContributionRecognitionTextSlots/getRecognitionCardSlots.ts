import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  RECOGNITION_ITEM,
  RECOGNITION_UNIT_HALF_STROKE,
  createRecognitionNeighbor,
  getRecognitionObjectX,
  getRecognitionSlotDiagnostic,
  type RecognitionFramePose,
  type RecognitionThemeMetrics,
} from "../PeerContributionRecognitionTextGeometry";
import { getRecognitionNoteFoldBox } from "./getRecognitionObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PeerContributionRecognition.schema";

/** Shared context passed between recognition slot builders. */
export type RecognitionBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly RecognitionFramePose[];
  metrics: RecognitionThemeMetrics;
};

/** Specification for one cleared `peer-contribution-recognition` slot. */
export type RecognitionSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isSlotVisible: (pose: Readonly<RecognitionFramePose>) => boolean;
  boxNeighborId?: string;
  shapeNeighborId?: string;
  motionNeighborId?: string;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

type ContributionSlotsOptions = {
  context: Readonly<RecognitionBuildContext>;
  createClearedSlot: (
    context: Readonly<RecognitionBuildContext>,
    spec: Readonly<RecognitionSlotSpec>,
  ) => WrappedTextSlot;
};

function _getAcknowledgmentBoxEdges(
  baseSlot: WrappedTextSlot,
  form: Input["acknowledgment"]["form"],
  metrics: Readonly<RecognitionThemeMetrics>,
): StockBoundsEdges {
  const radius =
    form === "spoken"
      ? metrics.spokenCornerRadius
      : metrics.writtenCornerRadius;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 590,
    height: 90,
    radius,
    stroke: RECOGNITION_UNIT_HALF_STROKE,
    top: 30,
  });
  return {
    left: 310 + RECOGNITION_UNIT_HALF_STROKE + inset,
    top: 30 + RECOGNITION_UNIT_HALF_STROKE,
    right: 900 - RECOGNITION_UNIT_HALF_STROKE - inset,
    bottom: 120 - RECOGNITION_UNIT_HALF_STROKE,
  };
}

/** Declares the acknowledgment slot with corner and note-fold bounds. */
export function getRecognitionAcknowledgmentSlot(
  context: Readonly<RecognitionBuildContext>,
): WrappedTextSlot {
  const { input, theme, metrics } = context;
  const { form, text } = input.acknowledgment;
  const baseSlot = getStockLabelSlot(
    theme,
    RECOGNITION_ITEM,
    ["acknowledgment", "text"],
    text,
    330,
    55,
    550,
    18,
    3,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: _getAcknowledgmentBoxEdges(baseSlot, form, metrics),
      obstacles: form === "note" ? [getRecognitionNoteFoldBox()] : [],
    }),
    ...getRecognitionSlotDiagnostic({
      theme,
      boxNeighbor: createRecognitionNeighbor(
        "acknowledgment.box",
        "sketch.box",
      ),
      shapeNeighbor: createRecognitionNeighbor(
        "acknowledgment.form",
        "sketch.shape",
      ),
      motionNeighbor: createRecognitionNeighbor(
        "acknowledgment.reveal",
        "motion.reveal.easing",
      ),
      motionKinds: ["reveal"],
    }),
  };
}

function _buildContributionAuthorSlot(
  options: Readonly<ContributionSlotsOptions>,
  index: number,
  objectX: number,
): WrappedTextSlot[] {
  const { context, createClearedSlot } = options;
  const { input } = context;
  const item = input.contributions[index];
  if (!input.showAuthorshipTab && item.id !== input.focusedContributionId) {
    return [];
  }
  return [
    createClearedSlot(context, {
      slotId: `contributions.${index}.author`,
      fieldPath: ["people", "contributor"],
      text: input.people.contributor,
      x: objectX,
      y: 365,
      width: 180,
      fontSize: 14,
      maxLines: 3,
      isSlotVisible: (pose) => {
        return pose.objectsVisible[index];
      },
      boxNeighborId: `contributions.${index}.body`,
      shapeNeighborId: input.showAuthorshipTab
        ? `contributions.${index}.tab`
        : "exchange.anchor",
      motionNeighborId: "exchange.arm",
      motionKinds: ["travel", "reveal"],
    }),
  ];
}

/** Declares contribution caption and conditional authorship slots. */
export function getRecognitionContributionSlots(
  options: Readonly<ContributionSlotsOptions>,
): WrappedTextSlot[] {
  const { context, createClearedSlot } = options;
  const { input } = context;
  return input.contributions.flatMap((item, index) => {
    const objectX = getRecognitionObjectX(input.contributions.length, index);
    const labelSlot = createClearedSlot(context, {
      slotId: `contributions.${index}.label`,
      fieldPath: ["contributions", index, "label"],
      text: item.label,
      x: objectX - 10,
      y: 145,
      width: 180,
      fontSize: 16,
      maxLines: 4,
      isSlotVisible: (pose) => {
        return pose.objectsVisible[index];
      },
      boxNeighborId: `contributions.${index}.body`,
      shapeNeighborId: "acknowledgment.tail",
      motionNeighborId: `contributions.${index}.reveal`,
      motionKinds: ["travel", "reveal"],
    });
    return [
      labelSlot,
      ..._buildContributionAuthorSlot(options, index, objectX),
    ];
  });
}
