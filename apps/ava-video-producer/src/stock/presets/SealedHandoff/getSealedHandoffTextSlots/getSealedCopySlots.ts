import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SEALED_HANDOFF_ITEM,
  createSealedNeighbor,
  getSealedSlotDiagnostic,
  type SealedFramePose,
  type SealedThemeMetrics,
} from "../SealedHandoffTextGeometry";
import { getSealedCopyObstaclesForPose } from "./getSealedCopyObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SealedHandoff.schema";

/** Shared theme, timeline, and corner metrics for Sealed Handoff builders. */
export type SealedBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly SealedFramePose[];
  metrics: Readonly<SealedThemeMetrics>;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _finalizeCopySlot(
  context: Readonly<SealedBuildContext>,
  baseSlot: WrappedTextSlot,
  bands: ReturnType<typeof getStockSlotLineBounds>,
  shapeNeighbor: TextSlotIdentity,
): WrappedTextSlot {
  const obstacles = context.timeline.flatMap((pose) => {
    return getSealedCopyObstaclesForPose(pose, bands);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getSealedSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor,
      motionNeighbor: createSealedNeighbor(
        "envelope.body",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getStateCopySlot(
  context: Readonly<SealedBuildContext>,
): WrappedTextSlot {
  const { input, theme } = context;
  const stateTexts = [
    input.copy.contents,
    input.copy.covered,
    input.copy.received,
    ...(input.revealRule === "recipient" ? [input.copy.opened] : []),
  ];
  const stateBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SEALED_HANDOFF_ITEM,
      ["copy", "contents"],
      input.copy.contents,
      480,
      72,
      700,
      14,
      2,
    ),
    anchor: "middle",
    envelopeTexts: stateTexts,
  };
  const stateBands = stateTexts.flatMap((text) => {
    return getStockSlotLineBounds({
      ...stateBase,
      text,
      envelopeTexts: undefined,
    });
  });
  return _finalizeCopySlot(
    context,
    stateBase,
    stateBands,
    createSealedNeighbor("envelope.flap", "sketch.shape"),
  );
}

/** Declares top state copy and bottom example copy slots for handoff. */
export function getSealedCopySlots(
  context: Readonly<SealedBuildContext>,
): WrappedTextSlot[] {
  const exampleBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      SEALED_HANDOFF_ITEM,
      ["copy", "example"],
      context.input.copy.example,
      480,
      580,
      700,
      14,
      2,
    ),
    anchor: "middle",
  };
  return [
    _getStateCopySlot(context),
    _finalizeCopySlot(
      context,
      exampleBase,
      getStockSlotLineBounds(exampleBase),
      createSealedNeighbor("arrival.tray", "sketch.shape"),
    ),
  ];
}
