import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  OFFLINE_LEDGER_ITEM,
  createLedgerNeighbor,
  getLedgerSlotDiagnostic,
  getLedgerThemeMetrics,
  getLedgerTimelineFromTheme,
} from "../OfflineLedgerTextGeometry";
import { getLedgerClearanceRelations } from "./getLedgerClearanceRelations";
import {
  getLedgerEntrySlots,
  getLedgerSurfaceSlot,
  type LedgerBuildContext,
} from "./getLedgerEntrySlots";
import { getLedgerOuterCopyObstacles } from "./getLedgerObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OfflineLedger.schema";

type OuterCaptionSpec = {
  field: keyof Input["copy"];
  y: number;
  hasBoxNeighbor: boolean;
  hasLaptopShapeNeighbor: boolean;
  isVisible: (frame: number) => boolean;
};

const OUTER_CAPTION_SPECS: readonly OuterCaptionSpec[] = [
  {
    field: "connected",
    y: 65,
    hasBoxNeighbor: true,
    hasLaptopShapeNeighbor: false,
    isVisible: (frame) => {
      return frame < 36;
    },
  },
  {
    field: "offline",
    y: 65,
    hasBoxNeighbor: true,
    hasLaptopShapeNeighbor: false,
    isVisible: (frame) => {
      return frame >= 36;
    },
  },
  {
    field: "storage",
    y: 514,
    hasBoxNeighbor: true,
    hasLaptopShapeNeighbor: true,
    isVisible: (frame) => {
      return frame >= 44;
    },
  },
  {
    field: "retained",
    y: 546,
    hasBoxNeighbor: false,
    hasLaptopShapeNeighbor: false,
    isVisible: (frame) => {
      return frame >= 108;
    },
  },
  {
    field: "example",
    y: 580,
    hasBoxNeighbor: true,
    hasLaptopShapeNeighbor: true,
    isVisible: () => {
      return true;
    },
  },
];

function _getOuterCaptionDiagnostic(
  context: Readonly<LedgerBuildContext>,
  spec: Readonly<OuterCaptionSpec>,
): ReturnType<typeof getLedgerSlotDiagnostic> {
  const isStorageBlank =
    spec.field === "retained" && context.input.copy.storage.trim().length === 0;
  const hasBoxNeighbor = spec.hasBoxNeighbor || isStorageBlank;
  const hasLaptopShapeNeighbor = spec.hasLaptopShapeNeighbor || isStorageBlank;
  return getLedgerSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: hasBoxNeighbor
      ? createLedgerNeighbor("device.casing", "sketch.box")
      : undefined,
    shapeNeighbor:
      hasLaptopShapeNeighbor && context.input.deviceShape === "laptop"
        ? createLedgerNeighbor("device.laptopBase", "sketch.shape")
        : undefined,
    motionNeighbor: createLedgerNeighbor("ledger.motion", "motion.exit.easing"),
  });
}

function _buildOuterCaptionSlot(
  context: Readonly<LedgerBuildContext>,
  spec: Readonly<OuterCaptionSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      OFFLINE_LEDGER_ITEM,
      ["copy", spec.field],
      input.copy[spec.field],
      480,
      spec.y,
      600,
      14,
      2,
    ),
    anchor: "middle",
  };
  const obstacles = timeline
    .filter((pose) => {
      return spec.isVisible(pose.frame);
    })
    .flatMap((pose) => {
      return getLedgerOuterCopyObstacles(input, pose, metrics);
    });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ..._getOuterCaptionDiagnostic(context, spec),
  };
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
 * Declares outer captions, surface label, and page entry text slots for
 * `offline-ledger` when `showLabels` is enabled, or `[]` when hidden.
 */
export function getOfflineLedgerTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const context: LedgerBuildContext = {
    input,
    theme,
    timeline: getLedgerTimelineFromTheme(input, theme),
    metrics: getLedgerThemeMetrics(input, theme),
  };
  const slots = [
    ...OUTER_CAPTION_SPECS.map((spec) => {
      return _buildOuterCaptionSlot(context, spec);
    }),
    getLedgerSurfaceSlot(context),
    ...getLedgerEntrySlots(context),
  ];
  return withStockTextClearance(slots, getLedgerClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
