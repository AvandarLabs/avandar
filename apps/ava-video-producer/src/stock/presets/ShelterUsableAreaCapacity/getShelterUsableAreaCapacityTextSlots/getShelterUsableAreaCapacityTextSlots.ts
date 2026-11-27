import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createShelterNeighbor,
  getShelterSlotDiagnostic,
  getShelterThemeMetrics,
  getShelterTimelineFromTheme,
  type ShelterMotionKind,
  type ShelterSlotDiagnostic,
} from "../ShelterUsableAreaCapacityTextGeometry";
import {
  clearShelterObstacleBands,
  doesShelterCategoryContribute,
  doesShelterMotionStrictlyTighten,
  type ShelterObstacle,
} from "./clearShelterObstacleBands";
import { getShelterClearanceRelations } from "./getShelterClearanceRelations";
import { getShelterHeaderAndLegendSlots } from "./getShelterHeaderAndLegendSlots";
import { getShelterPoseObstacles } from "./getShelterObstacleHelpers";
import {
  SHELTER_REVEALED_SLOT_IDS,
  getShelterRevealedSlots,
} from "./getShelterRevealedSlots";
import {
  clearShelterTileSlot,
  getShelterTileSlots,
  type ShelterTileClearContext,
} from "./getShelterTileSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

const SHELTER_MOTION_KINDS: readonly ShelterMotionKind[] = [
  "entrance",
  "reveal",
];

function _getStaticSlotDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly ShelterObstacle[],
): ShelterSlotDiagnostic | undefined {
  const byKind = (kind: "box" | "shape") => {
    return obstacles.filter((obstacle) => {
      return obstacle.kind === kind;
    });
  };
  const boxRect = clearShelterObstacleBands(bands, baseRect, byKind("box"));
  const shapeRect = clearShelterObstacleBands(bands, baseRect, byKind("shape"));
  const motionKinds = SHELTER_MOTION_KINDS.filter((kind) => {
    const withoutKind = clearShelterObstacleBands(
      bands,
      baseRect,
      obstacles.filter((obstacle) => {
        return !obstacle.motions.some((motionKind) => {
          return motionKind === kind;
        });
      }),
    );
    return doesShelterMotionStrictlyTighten(withoutKind, allRect);
  });
  return getShelterSlotDiagnostic({
    theme,
    boxNeighbor: doesShelterCategoryContribute(baseRect, allRect, boxRect)
      ? createShelterNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesShelterCategoryContribute(baseRect, allRect, shapeRect)
      ? createShelterNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createShelterNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

function _clearStaticShelterSlot(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly ShelterObstacle[],
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearShelterObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getStaticSlotDiagnostic(
    slot,
    theme,
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

function _collectShelterTimelineObstacles(
  input: Readonly<Input>,
  timeline: ReturnType<typeof getShelterTimelineFromTheme>,
  metrics: ReturnType<typeof getShelterThemeMetrics>,
): {
  allObstacles: ShelterObstacle[];
  revealedObstacles: ShelterObstacle[];
} {
  return {
    allObstacles: timeline.flatMap((pose) => {
      return getShelterPoseObstacles(input, pose, metrics);
    }),
    revealedObstacles: timeline
      .filter((pose) => {
        return pose.reveal > 0;
      })
      .flatMap((pose) => {
        return getShelterPoseObstacles(input, pose, metrics);
      }),
  };
}

function _getAlwaysVisibleTextBands(
  headerSlots: readonly WrappedTextSlot[],
): StockSlotLineBox[] {
  return headerSlots
    .filter((slot) => {
      return slot.slotId !== "copy.context";
    })
    .flatMap(getStockSlotLineBounds);
}

/**
 * Declares context, accounting, legend, revealed measures/summary, and moving
 * excluded-tile role-number slots for `shelter-usable-area-capacity`.
 */
export function getShelterUsableAreaCapacityTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getShelterTimelineFromTheme(input, theme);
  const metrics = getShelterThemeMetrics(theme);
  const { allObstacles, revealedObstacles } = _collectShelterTimelineObstacles(
    input,
    timeline,
    metrics,
  );
  const headerSlots = getShelterHeaderAndLegendSlots({ input, theme });
  const revealedSlots = getShelterRevealedSlots({ input, theme });
  const tileContext: ShelterTileClearContext = {
    input,
    theme,
    timeline,
    metrics,
    alwaysVisibleTextBands: _getAlwaysVisibleTextBands(headerSlots),
    revealedTextBands: revealedSlots.flatMap(getStockSlotLineBounds),
  };
  return withStockTextClearance(
    [...headerSlots, ...revealedSlots, ...getShelterTileSlots(input, theme)],
    getShelterClearanceRelations(),
  ).map((slot) => {
    const [group, rawIndex] = slot.fieldPath;
    if (group === "floorTiles" && typeof rawIndex === "number") {
      return clearShelterTileSlot(
        slot as WrappedTextSlot,
        rawIndex,
        tileContext,
      );
    }
    const obstacles = SHELTER_REVEALED_SLOT_IDS.has(slot.slotId)
      ? revealedObstacles
      : allObstacles;
    return _clearStaticShelterSlot(slot as WrappedTextSlot, theme, obstacles);
  });
}
