import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  createGisNeighbor,
  getGisSlotDiagnostic,
  getGisTallyQuantities,
  GIS_TALLY_ITEM,
  type GisFramePose,
} from "../GisLayerIntersectionTallyTextGeometry";
import { GIS_CANVAS_EDGES, type GisBuildContext } from "./getGisHouseholdSlots";
import { getGisObstacleBoxes } from "./getGisObstacleBoxes";
import { getClippedGisObstacles } from "./getGisSegmentObstacles";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

type GisLabelSpec = {
  fieldPath: ReadonlyArray<string | number>;
  slotId?: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  visibleFrames: readonly GisFramePose[];
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
  motionNeighbor?: TextSlotIdentity;
};

function _buildClearedGisLabel(
  context: Readonly<GisBuildContext>,
  spec: Readonly<GisLabelSpec>,
): WrappedTextSlot {
  const { input, theme, metrics } = context;
  const label = getStockLabelSlot(
    theme,
    GIS_TALLY_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  const baseSlot = spec.slotId ? { ...label, slotId: spec.slotId } : label;
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = spec.visibleFrames.flatMap((pose) => {
    const poseObstacles = getGisObstacleBoxes({
      input,
      pose,
      metrics,
      includeBackgroundLayers: true,
      minHouseholdIndex: 0,
    });
    return getClippedGisObstacles(poseObstacles, bands);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: GIS_CANVAS_EDGES,
      obstacles,
    }),
    ...getGisSlotDiagnostic({
      theme,
      shapeNeighbor: spec.shapeNeighbor,
      motionKinds: spec.motionKinds,
      motionNeighbor: spec.motionNeighbor,
    }),
  };
}

function _getTopCaptionSpecs(
  context: Readonly<GisBuildContext>,
): GisLabelSpec[] {
  const { input, timeline } = context;
  const operationKey =
    input.operation === "intersection" ? "intersection" : "difference";
  const base = {
    x: 40,
    width: 880,
    fontSize: 16 as const,
    maxLines: 1,
    visibleFrames: timeline,
    shapeNeighbor: createGisNeighbor("map.shapes", "sketch.shape"),
    motionKinds: ["travel", "reveal"] as const,
    motionNeighbor: createGisNeighbor(
      "map.registration",
      "motion.travel.easing",
    ),
  };
  return [
    {
      ...base,
      fieldPath: ["copy", "context"],
      text: input.copy.context,
      y: 35,
    },
    {
      ...base,
      fieldPath: ["copy", operationKey],
      text: input.copy[operationKey],
      y: 79,
    },
  ];
}

function _getLayerLabelSpecs(
  context: Readonly<GisBuildContext>,
): GisLabelSpec[] {
  const { input, timeline } = context;
  const shapeNeighbor = createGisNeighbor("map.shapes", "sketch.shape");
  const motionNeighbor = createGisNeighbor(
    "map.registration",
    "motion.travel.easing",
  );
  return input.layers.map((layer, index): GisLabelSpec => {
    return {
      fieldPath: ["layers", index, "label"],
      text: layer.label,
      x: 40 + index * 270,
      y: 119,
      width: 250,
      fontSize: 14,
      maxLines: 3,
      visibleFrames: timeline,
      shapeNeighbor,
      motionKinds: ["travel", "reveal"],
      motionNeighbor,
    };
  });
}

function _getTallyHeadingSpecs(
  context: Readonly<GisBuildContext>,
): GisLabelSpec[] {
  const { input, timeline } = context;
  const tallyFrames = timeline.slice(108);
  const shapeNeighbor = createGisNeighbor("map.shapes", "sketch.shape");
  const motionNeighbor = createGisNeighbor(
    "result.reveal",
    "motion.reveal.easing",
  );
  const base = {
    y: 488,
    width: 240,
    fontSize: 12 as const,
    maxLines: 4,
    visibleFrames: tallyFrames,
    shapeNeighbor,
    motionKinds: ["travel", "reveal"] as const,
    motionNeighbor,
  };
  return [
    {
      ...base,
      fieldPath: ["copy", "selected"],
      text: input.copy.selected,
      x: 40,
    },
    { ...base, fieldPath: ["copy", "total"], text: input.copy.total, x: 300 },
  ];
}

function _getTallyReadoutSpecs(
  context: Readonly<GisBuildContext>,
): GisLabelSpec[] {
  const { input, timeline } = context;
  const { selectedQuantity, totalQuantity } = getGisTallyQuantities(input);
  const tallyFrames = timeline.slice(108);
  const shapeNeighbor = createGisNeighbor("map.shapes", "sketch.shape");
  const motionNeighbor = createGisNeighbor(
    "result.reveal",
    "motion.reveal.easing",
  );
  return [
    {
      fieldPath: ["copy", "selected"],
      slotId: "tally.ratio",
      text: `${selectedQuantity} / ${totalQuantity}`,
      x: 40,
      y: 574,
      width: 160,
      fontSize: 24,
      maxLines: 1,
      visibleFrames: tallyFrames,
      shapeNeighbor,
      motionKinds: ["travel", "reveal"] as const,
      motionNeighbor,
    },
    {
      fieldPath: ["copy", input.measure],
      text: input.copy[input.measure],
      x: 220,
      y: 556,
      width: 320,
      fontSize: 14,
      maxLines: 3,
      visibleFrames: tallyFrames,
      shapeNeighbor,
      motionKinds: ["travel", "reveal"] as const,
      motionNeighbor,
    },
  ];
}

/** Declares top captions, layer labels, and bottom tally readout slots. */
export function getGisCaptionAndTallySlots(
  context: Readonly<GisBuildContext>,
): WrappedTextSlot[] {
  return [
    ..._getTopCaptionSpecs(context),
    ..._getLayerLabelSpecs(context),
    ..._getTallyHeadingSpecs(context),
    ..._getTallyReadoutSpecs(context),
  ].map((spec) => {
    return _buildClearedGisLabel(context, spec);
  });
}
