import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createMobileClinicNeighbor,
  getMobileClinicSlotDiagnostic,
  getMobileClinicThemeMetrics,
  getMobileClinicTimelineFromTheme,
  type MobileClinicMotionKind,
  type MobileClinicObstacle,
  type MobileClinicSlotDiagnostic,
} from "../MobileClinicRelocationTextGeometry";
import {
  clearMobileClinicObstacleBands,
  doesMobileClinicCategoryContribute,
} from "./clearMobileClinicObstacleBands";
import { getMobileClinicClearanceRelations } from "./getMobileClinicClearanceRelations";
import { getMobileClinicMapAndSlotTextSlots } from "./getMobileClinicMapAndSlotTextSlots";
import { getMobileClinicObstacles } from "./getMobileClinicObstacles";
import { getMobileClinicPeopleAndLedgerSlots } from "./getMobileClinicPeopleAndLedgerSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MobileClinicRelocation.schema";

type ClinicDiagCheck = Readonly<{
  slotId: string;
  theme: ResolvedVideoTheme;
  bands: ReturnType<typeof getStockSlotLineBounds>;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly MobileClinicObstacle[];
}>;

const MOTION_KINDS: readonly MobileClinicMotionKind[] = [
  "travel",
  "exit",
  "entrance",
];

function _matchesCategory(
  check: ClinicDiagCheck,
  predicate: (item: MobileClinicObstacle) => boolean,
): boolean {
  return doesMobileClinicCategoryContribute(
    check.baseRect,
    check.allRect,
    clearMobileClinicObstacleBands(
      check.bands,
      check.baseRect,
      check.obstacles.filter(predicate),
    ),
  );
}

function _getSlotDiagnostic(
  check: ClinicDiagCheck,
): MobileClinicSlotDiagnostic | undefined {
  const { slotId, theme } = check;
  const hasBox =
    theme.semantic.sketch.box.roughness > 0 &&
    _matchesCategory(check, (item) => {
      return item.kind === "box";
    });
  const hasShape =
    theme.semantic.sketch.shape.roughness > 0 &&
    _matchesCategory(check, (item) => {
      return item.kind === "shape";
    });
  const activeMotions = MOTION_KINDS.filter((kind) => {
    return _matchesCategory(check, (item) => {
      return new Set(item.motions ?? []).has(kind);
    });
  });
  return getMobileClinicSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createMobileClinicNeighbor(slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createMobileClinicNeighbor(slotId, "sketch.shape")
      : undefined,
    motionKinds: activeMotions,
    motionNeighbor:
      activeMotions.length > 0
        ? createMobileClinicNeighbor(
            "clinic.vehicle",
            `motion.${activeMotions[0]}.easing`,
          )
        : undefined,
  });
}

function _clearOneSlot(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  obstacles: readonly MobileClinicObstacle[],
): TextSlot {
  if (slot.policy === "single-line" || slot.text.trim().length === 0) {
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
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearMobileClinicObstacleBands(bands, baseRect, obstacles);
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ..._getSlotDiagnostic({
      slotId: slot.slotId,
      theme,
      bands,
      baseRect,
      allRect,
      obstacles,
    }),
  };
}

/**
 * Declares every map, site, slot, person, and conditional ledger text slot for
 * `mobile-clinic-relocation`.
 */
export function getMobileClinicRelocationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getMobileClinicThemeMetrics(theme);
  const timeline = getMobileClinicTimelineFromTheme(input, theme);
  const obstacles = getMobileClinicObstacles(input, metrics, timeline);
  const baseSlots: TextSlot[] = [
    ...getMobileClinicMapAndSlotTextSlots(input, theme),
    ...getMobileClinicPeopleAndLedgerSlots(input, theme),
  ];
  return withStockTextClearance(
    baseSlots,
    getMobileClinicClearanceRelations(input),
  ).map((slot) => {
    return _clearOneSlot(slot, theme, obstacles);
  });
}
