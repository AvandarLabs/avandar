import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SUPPORT_ITEM,
  createSupportBounds,
  createSupportNeighbor,
  getSupportSlotDiagnostic,
  type SupportBox,
  type SupportFramePose,
  type SupportThemeMetrics,
} from "../SupportRequestTextGeometry";
import { getSupportObstacleClearedBounds } from "./getSupportObstacleClearedBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SupportRequestResponse.schema";

/** Shared context passed to Support Request Response slot builders. */
export type SupportBuildContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly SupportFramePose[];
  metrics: Readonly<SupportThemeMetrics>;
};

const CANVAS_EDGES = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _createClearedLowerSlot(
  baseSlot: WrappedTextSlot,
  context: Readonly<SupportBuildContext>,
  extraObstacles: readonly SupportBox[] = [],
): WrappedTextSlot {
  const { theme, timeline, metrics } = context;
  return {
    ...baseSlot,
    availableBounds: getSupportObstacleClearedBounds({
      slot: baseSlot,
      initial: CANVAS_EDGES,
      timeline,
      metrics,
      isSlotVisible: (pose) => {
        return pose.participantsVisible;
      },
      includeBubbles: false,
      includeStaticFurniture: true,
      includeParticipants: true,
      extraObstacles,
    }),
    ...getSupportSlotDiagnostic({
      theme,
      shapeNeighbor: createSupportNeighbor("worktable.legs", "sketch.shape"),
      motionNeighbor: createSupportNeighbor(
        "participants.reveal",
        "motion.reveal.easing",
      ),
      motionKinds: ["reveal"],
    }),
  };
}

function _createSharedSlot(
  sharedBase: WrappedTextSlot,
  openBands: readonly SupportBox[],
  context: Readonly<SupportBuildContext>,
): WrappedTextSlot {
  const { theme, timeline, metrics } = context;
  return {
    ...sharedBase,
    availableBounds: getSupportObstacleClearedBounds({
      slot: sharedBase,
      initial: CANVAS_EDGES,
      timeline,
      metrics,
      isSlotVisible: (pose) => {
        return pose.sharedVisible;
      },
      includeBubbles: false,
      includeStaticFurniture: true,
      includeParticipants: true,
      extraObstacles: openBands,
    }),
    ...getSupportSlotDiagnostic({
      theme,
      boxNeighbor: createSupportNeighbor("secondChair", "sketch.box"),
      shapeNeighbor: createSupportNeighbor("colleague.arm", "sketch.shape"),
      motionNeighbor: createSupportNeighbor(
        "participants.join",
        "motion.travel.easing",
      ),
    }),
  };
}

function _createOptionalSharedBase(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot | undefined {
  if (input.response.state !== "joins") {
    return undefined;
  }
  return getStockLabelSlot(
    theme,
    SUPPORT_ITEM,
    ["labels", "shared"],
    input.labels.shared,
    650,
    448,
    250,
    14,
    3,
  );
}

type LowerBaseSlots = {
  requester: WrappedTextSlot;
  ownedBy: WrappedTextSlot;
  open: WrappedTextSlot;
  shared: WrappedTextSlot | undefined;
};

function _createLowerBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): LowerBaseSlots {
  return {
    requester: getStockLabelSlot(
      theme,
      SUPPORT_ITEM,
      ["people", "requester"],
      input.people.requester,
      60,
      448,
      220,
      20,
      3,
    ),
    ownedBy: getStockLabelSlot(
      theme,
      SUPPORT_ITEM,
      ["labels", "ownedBy"],
      input.labels.ownedBy,
      310,
      448,
      260,
      14,
      3,
    ),
    open: getStockLabelSlot(
      theme,
      SUPPORT_ITEM,
      ["labels", "open"],
      input.labels.open,
      300,
      518,
      350,
      16,
      3,
    ),
    shared: _createOptionalSharedBase(input, theme),
  };
}

/** Declares requester, owner, open, optional shared, and footer slots. */
export function getSupportLowerSceneSlots(
  context: Readonly<SupportBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const bases = _createLowerBaseSlots(input, theme);
  const openBands = getStockSlotLineBounds(bases.open);
  const sharedBands = bases.shared ? getStockSlotLineBounds(bases.shared) : [];
  const exampleSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SUPPORT_ITEM,
      ["labels", "example"],
      input.labels.example,
      60,
      570,
      840,
      14,
      2,
    ),
    availableBounds: createSupportBounds({
      left: 0,
      top: 425,
      right: STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.height,
    }),
  };
  return [
    _createClearedLowerSlot(bases.requester, context),
    _createClearedLowerSlot(bases.ownedBy, context),
    _createClearedLowerSlot(bases.open, context, sharedBands),
    ...(bases.shared
      ? [_createSharedSlot(bases.shared, openBands, context)]
      : []),
    exampleSlot,
  ];
}
