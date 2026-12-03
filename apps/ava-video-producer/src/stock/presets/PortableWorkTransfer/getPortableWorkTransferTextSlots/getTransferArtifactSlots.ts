import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  TRANSFER_FOLIO_END_X,
  TRANSFER_ITEM,
  TRANSFER_UNIT_HALF_STROKE,
  createTransferNeighbor,
  getTransferSlotDiagnostic,
  type TransferFramePose,
  type TransferThemeMetrics,
} from "../PortableWorkTransferTextGeometry";
import {
  getBoundsClearedOfTransferOwner,
  getTransferFolioInnerRect,
  getVisibleTransferCopyPoses,
} from "./getTransferCoverSlots";
import { getArtifactIconBox } from "./getTransferObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PortableWorkTransfer.schema";

/** Shared theme, timeline, and geometry metrics for transfer slots. */
export type TransferBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly TransferFramePose[];
  metrics: Readonly<TransferThemeMetrics>;
};

type ArtifactFieldSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

type CardInnerOptions = {
  baseSlot: WrappedTextSlot;
  cardX: number;
  cardY: number;
  kind: Input["artifacts"][number]["kind"];
  chipCornerRadius: number;
};

type CopyPoseBoundsOptions = {
  index: number;
  settledCopyX: number;
  folioHeight: number;
  metrics: Readonly<TransferThemeMetrics>;
};

function _getCardClearedRect(
  options: Readonly<CardInnerOptions>,
): StockTextRectangle {
  const { baseSlot, cardX, cardY, kind, chipCornerRadius } = options;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 240,
    height: 80,
    radius: chipCornerRadius,
    stroke: TRANSFER_UNIT_HALF_STROKE,
    top: cardY,
  });
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: {
      left: cardX + TRANSFER_UNIT_HALF_STROKE + inset,
      top: cardY + TRANSFER_UNIT_HALF_STROKE,
      right: cardX + 240 - TRANSFER_UNIT_HALF_STROKE - inset,
      bottom: cardY + 80 - TRANSFER_UNIT_HALF_STROKE,
    },
    obstacles: [getArtifactIconBox(kind, cardX, cardY)],
  });
}

function _intersectCopyPoseBounds(
  current: Readonly<StockTextRectangle>,
  baseSlot: WrappedTextSlot,
  pose: Readonly<TransferFramePose>,
  options: Readonly<CopyPoseBoundsOptions>,
): StockTextRectangle {
  const copyX = pose.copyXs[options.index];
  const deltaX = copyX - options.settledCopyX;
  const withCanvas = getIntersectedStockBounds(current, {
    x: -deltaX,
    y: 0,
    width: STOCK_TEXT_CANVAS.width,
    height: STOCK_TEXT_CANVAS.height,
  });
  const isPacked = copyX >= pose.folioX && copyX + 240 <= pose.folioX + 264;
  return isPacked
    ? getIntersectedStockBounds(
        withCanvas,
        getTransferFolioInnerRect(
          baseSlot,
          pose.folioX - deltaX,
          options.folioHeight,
          options.metrics,
        ),
      )
    : withCanvas;
}

function _getCopyBoundsAcrossPoses(
  context: Readonly<TransferBuildContext>,
  baseSlot: WrappedTextSlot,
  index: number,
  settledCopyX: number,
): StockTextRectangle {
  const { input, metrics, timeline } = context;
  const cardRect = _getCardClearedRect({
    baseSlot,
    cardX: settledCopyX,
    cardY: 210 + index * 86,
    kind: input.artifacts[index].kind,
    chipCornerRadius: metrics.chipCornerRadius,
  });
  const folioHeight = input.artifacts.length * 86 + 10;
  const visiblePoses = getVisibleTransferCopyPoses(timeline, index);
  const containerRect = visiblePoses.reduce<StockTextRectangle>(
    (current, pose) => {
      return _intersectCopyPoseBounds(current, baseSlot, pose, {
        index,
        settledCopyX,
        folioHeight,
        metrics,
      });
    },
    cardRect,
  );
  return getBoundsClearedOfTransferOwner({
    baseSlot,
    initialRect: containerRect,
    poses: visiblePoses,
    getDeltaX: (pose) => {
      return pose.copyXs[index] - settledCopyX;
    },
    metrics,
    closedFolioHeight: folioHeight,
  });
}

function _getRowFieldSpecs(
  input: Readonly<Input>,
  index: number,
  cardX: number,
  variant: "original" | "copy",
): ArtifactFieldSpec[] {
  const artifact = input.artifacts[index];
  const rowY = 210 + index * 86;
  const labelSpec: ArtifactFieldSpec = {
    slotId: `artifacts.${index}.${variant}.label`,
    fieldPath: ["artifacts", index, "label"],
    text: artifact.label,
    x: cardX + 36,
    y: rowY + 15,
    width: 196,
    fontSize: 14,
    maxLines: 3,
  };
  if (!input.showIdentityTabs) {
    return [labelSpec];
  }
  return [
    labelSpec,
    {
      slotId: `artifacts.${index}.${variant}.id`,
      fieldPath: ["artifacts", index, "id"],
      text: artifact.id,
      x: cardX + 36,
      y: rowY + 62,
      width: 196,
      fontSize: 12,
      maxLines: 2,
    },
  ];
}

function _getOriginalClearedBounds(
  context: Readonly<TransferBuildContext>,
  baseSlot: WrappedTextSlot,
  index: number,
  cardX: number,
): StockTextRectangle {
  const { input, metrics, timeline } = context;
  return getBoundsClearedOfTransferOwner({
    baseSlot,
    initialRect: _getCardClearedRect({
      baseSlot,
      cardX,
      cardY: 210 + index * 86,
      kind: input.artifacts[index].kind,
      chipCornerRadius: metrics.chipCornerRadius,
    }),
    poses: timeline,
    getDeltaX: () => {
      return 0;
    },
    metrics,
  });
}

function _buildOneCardSlot(
  context: Readonly<TransferBuildContext>,
  spec: Readonly<ArtifactFieldSpec>,
  index: number,
  cardX: number,
  isCopy: boolean,
): WrappedTextSlot {
  const { theme } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      TRANSFER_ITEM,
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
  return {
    ...baseSlot,
    availableBounds: isCopy
      ? _getCopyBoundsAcrossPoses(context, baseSlot, index, cardX)
      : _getOriginalClearedBounds(context, baseSlot, index, cardX),
    ...getTransferSlotDiagnostic({
      theme,
      boxNeighbor: createTransferNeighbor(
        isCopy ? "folio.copy" : "original.card",
        "sketch.box",
      ),
      shapeNeighbor: createTransferNeighbor("artifact.icon", "sketch.shape"),
      motionNeighbor: createTransferNeighbor(
        "folio.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildCardRowSlots(
  context: Readonly<TransferBuildContext>,
  index: number,
  variant: "original" | "copy",
): WrappedTextSlot[] {
  const { input } = context;
  const isCopy = variant === "copy";
  const cardX = !isCopy
    ? 50
    : input.transferState === "accepted"
      ? 350
      : TRANSFER_FOLIO_END_X + 12;
  return _getRowFieldSpecs(input, index, cardX, variant).map((spec) => {
    return _buildOneCardSlot(context, spec, index, cardX, isCopy);
  });
}

/**
 * Declares original and transfer-copy artifact text slots for
 * `portable-work-transfer`.
 */
export function getTransferArtifactSlots(
  context: Readonly<TransferBuildContext>,
): WrappedTextSlot[] {
  return [
    ...context.input.artifacts.flatMap((_artifact, index) => {
      return _buildCardRowSlots(context, index, "original");
    }),
    ...context.input.artifacts.flatMap((_artifact, index) => {
      return _buildCardRowSlots(context, index, "copy");
    }),
  ];
}
