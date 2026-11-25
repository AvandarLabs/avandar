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
  TRANSFER_ITEM,
  createTransferNeighbor,
  getTransferSlotDiagnostic,
  getTransferThemeMetrics,
  getTransferTimelineFromTheme,
  type TransferFramePose,
} from "../PortableWorkTransferTextGeometry";
import {
  getTransferArtifactSlots,
  type TransferBuildContext,
} from "./getTransferArtifactSlots";
import { getTransferClearanceRelations } from "./getTransferClearanceRelations";
import { getTransferCoverSlots } from "./getTransferCoverSlots";
import { getTransferObstacleBoxes } from "./getTransferObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PortableWorkTransfer.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type CaptionSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isSlotVisible: (pose: Readonly<TransferFramePose>) => boolean;
  boxNeighborId?: string;
  shapeNeighborId?: string;
  motionNeighborId?: string;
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

function _getCaptionDiagnostic(
  theme: ResolvedVideoTheme,
  spec: Readonly<CaptionSpec>,
): ReturnType<typeof getTransferSlotDiagnostic> {
  return getTransferSlotDiagnostic({
    theme,
    boxNeighbor: spec.boxNeighborId
      ? createTransferNeighbor(spec.boxNeighborId, "sketch.box")
      : undefined,
    shapeNeighbor: spec.shapeNeighborId
      ? createTransferNeighbor(spec.shapeNeighborId, "sketch.shape")
      : undefined,
    motionNeighbor: spec.motionNeighborId
      ? createTransferNeighbor(spec.motionNeighborId, "motion.travel.easing")
      : undefined,
  });
}

function _buildCaptionSlot(
  context: Readonly<TransferBuildContext>,
  spec: Readonly<CaptionSpec>,
): WrappedTextSlot {
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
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
  const obstacles = getTransferObstacleBoxes({
    input: context.input,
    timeline: context.timeline,
    metrics: context.metrics,
    isSlotVisible: spec.isSlotVisible,
    includeFolioAndCopies: true,
    includeOwner: true,
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ..._getCaptionDiagnostic(context.theme, spec),
  };
}

function _getStaticCaptionSpecs(input: Readonly<Input>): CaptionSpec[] {
  return [
    {
      slotId: "tools.source",
      fieldPath: ["tools", "source"],
      text: input.tools.source,
      x: 48,
      y: 40,
      width: 280,
      fontSize: 20,
      maxLines: 3,
      isSlotVisible: _isAlwaysVisible,
    },
    {
      slotId: "tools.destination",
      fieldPath: ["tools", "destination"],
      text: input.tools.destination,
      x: 640,
      y: 40,
      width: 280,
      fontSize: 20,
      maxLines: 3,
      isSlotVisible: _isAlwaysVisible,
    },
    {
      slotId: "labels.originals",
      fieldPath: ["labels", "originals"],
      text: input.labels.originals,
      x: 48,
      y: 124,
      width: 270,
      fontSize: 16,
      maxLines: 4,
      isSlotVisible: _isAlwaysVisible,
      boxNeighborId: "original.card",
    },
  ];
}

function _createDynamicCaptionSpec(
  input: Readonly<Input>,
  key: "copies" | "portable" | "received" | "pending",
  x: number,
): CaptionSpec {
  const slotId = `labels.${key}`;
  return {
    slotId,
    fieldPath: ["labels", key],
    text: input.labels[key],
    x,
    y: 124,
    width: 264,
    fontSize: 16,
    maxLines: 4,
    isSlotVisible: (pose) => {
      return pose.activeCaptionId === slotId;
    },
    boxNeighborId: "folio.body",
    shapeNeighborId: "folio.handle",
    motionNeighborId: "folio.travel",
  };
}

function _getDynamicCaptionSpecs(input: Readonly<Input>): CaptionSpec[] {
  const isAccepted = input.transferState === "accepted";
  return [
    _createDynamicCaptionSpec(input, "copies", 350),
    _createDynamicCaptionSpec(input, "portable", 640),
    _createDynamicCaptionSpec(
      input,
      isAccepted ? "received" : "pending",
      isAccepted ? 350 : 640,
    ),
  ];
}

function _getFooterAndOwnerSpecs(input: Readonly<Input>): CaptionSpec[] {
  return [
    {
      slotId: "labels.example",
      fieldPath: ["labels", "example"],
      text: input.labels.example,
      x: 48,
      y: 580,
      width: 864,
      fontSize: 14,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
      shapeNeighborId: "transfer.benches",
    },
    {
      slotId: "ownerLabel",
      fieldPath: ["ownerLabel"],
      text: input.ownerLabel,
      x: 335,
      y: 58,
      width: 280,
      fontSize: 16,
      maxLines: 3,
      isSlotVisible: _isAlwaysVisible,
      motionNeighborId: "folio.travel",
    },
  ];
}

/**
 * Declares every painted text slot for `portable-work-transfer` in authored
 * viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getPortableWorkTransferTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const context: TransferBuildContext = {
    input,
    theme,
    timeline: getTransferTimelineFromTheme(input, theme),
    metrics: getTransferThemeMetrics(theme),
  };
  const captionSpecs = [
    ..._getStaticCaptionSpecs(input),
    ..._getDynamicCaptionSpecs(input),
    ..._getFooterAndOwnerSpecs(input),
  ];
  const coverSlots = getTransferCoverSlots(context);
  const declared: TextSlot[] = [
    ...captionSpecs.map((spec) => {
      return _buildCaptionSlot(context, spec);
    }),
    ...getTransferArtifactSlots(context),
    ...coverSlots,
  ];
  return [
    ...withStockTextClearance(
      declared,
      getTransferClearanceRelations(input, coverSlots.length > 0),
    ),
  ];
}
