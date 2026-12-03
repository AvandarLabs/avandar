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
  VOLUME_ITEM,
  createVolumeNeighbor,
  getEqualCountThemeMetrics,
  getEqualCountTimelineFromTheme,
  getVolumeSlotDiagnostic,
} from "../EqualCountUnequalVolumeTextGeometry";
import { getVolumeClearanceRelations } from "./getVolumeClearanceRelations";
import {
  getVolumeGroupSlots,
  type VolumeBuildContext,
  type VolumeClearedSlotSpec,
} from "./getVolumeGroupSlots";
import { getVolumeObstacleBoxes } from "./getVolumeObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EqualCountUnequalVolume.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type BaseSlotSpec = Pick<
  VolumeClearedSlotSpec,
  | "slotId"
  | "fieldPath"
  | "text"
  | "x"
  | "y"
  | "width"
  | "fontSize"
  | "maxLines"
>;

const CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _isAlwaysVisible(): boolean {
  return true;
}

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<BaseSlotSpec>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      VOLUME_ITEM,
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
  context: Readonly<VolumeBuildContext>,
  spec: Readonly<VolumeClearedSlotSpec>,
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
      obstacles: getVolumeObstacleBoxes({
        input: context.input,
        timeline: context.timeline,
        isSlotVisible: spec.isSlotVisible,
      }),
    }),
    ...getVolumeSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: spec.boxNeighborId
        ? createVolumeNeighbor(spec.boxNeighborId, "sketch.box")
        : undefined,
      shapeNeighbor: spec.shapeNeighborId
        ? createVolumeNeighbor(spec.shapeNeighborId, "sketch.shape")
        : undefined,
      motionNeighbor: spec.motionNeighborId
        ? createVolumeNeighbor(spec.motionNeighborId, motionToken)
        : undefined,
      motionKinds,
    }),
  };
}

function _buildHeaderChromeSlots(
  context: Readonly<VolumeBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  return [
    _createClearedSlot(context, {
      slotId: "copy.count",
      fieldPath: ["copy", "count"],
      text: input.copy.count,
      x: 55,
      y: 45,
      width: 375,
      fontSize: 14,
      maxLines: 2,
      isSlotVisible: _isAlwaysVisible,
    }),
    _createClearedSlot(context, {
      slotId: "copy.size",
      fieldPath: ["copy", "size"],
      text: input.copy.size,
      x: 440,
      y: 45,
      width: 460,
      fontSize: 14,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
    }),
    _createClearedSlot(context, {
      slotId: "itemKind",
      fieldPath: ["itemKind"],
      text: input.itemKind,
      x: 55,
      y: 80,
      width: 375,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
    }),
  ];
}

function _buildBasisSlot(
  context: Readonly<VolumeBuildContext>,
): WrappedTextSlot {
  return _createClearedSlot(context, {
    slotId: "measure.basisLabel",
    fieldPath: ["measure", "basisLabel"],
    text: context.input.measure.basisLabel,
    x: 55,
    y: 106,
    width: 840,
    fontSize: 14,
    maxLines: 1,
    isSlotVisible: _isAlwaysVisible,
    shapeNeighborId: "groups.0.scale",
    motionNeighborId: "groups.align",
    motionKinds: ["travel"],
  });
}

function _buildFooterSlots(
  context: Readonly<VolumeBuildContext>,
): WrappedTextSlot[] {
  const { copy } = context.input;
  return [
    _createClearedSlot(context, {
      slotId: "copy.proxyNote",
      fieldPath: ["copy", "proxyNote"],
      text: copy.proxyNote,
      x: 55,
      y: 548,
      width: 840,
      fontSize: 14,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
      shapeNeighborId: "groups.1.scale",
      motionNeighborId: "groups.1.total",
      motionKinds: ["reveal"],
    }),
    _createClearedSlot(context, {
      slotId: "copy.example",
      fieldPath: ["copy", "example"],
      text: copy.example,
      x: 55,
      y: 578,
      width: 840,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
    }),
  ];
}

/**
 * Declares every painted text slot for `equal-count-unequal-volume` in
 * authored viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getEqualCountUnequalVolumeTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const context: VolumeBuildContext = {
    input,
    theme,
    timeline: getEqualCountTimelineFromTheme(theme),
    metrics: getEqualCountThemeMetrics(theme),
  };
  const groupSlots = input.groups.flatMap((_group, groupIndex) => {
    return getVolumeGroupSlots({
      context,
      groupIndex,
      shelfY: 135 + groupIndex * 200,
      createBaseSlot: _createBaseSlot,
      createClearedSlot: _createClearedSlot,
    });
  });
  const declared: TextSlot[] = [
    ..._buildHeaderChromeSlots(context),
    _buildBasisSlot(context),
    ..._buildFooterSlots(context),
    ...groupSlots,
  ];
  return [
    ...withStockTextClearance(declared, getVolumeClearanceRelations(input)),
  ];
}
