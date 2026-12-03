import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createLeaseNeighbor,
  EXPIRING_LEASE_ITEM,
  getLeaseNativeValueRole,
  getLeaseSlotDiagnostic,
  type LeaseSceneObstacles,
} from "../ExpiringLeaseTextGeometry";
import { getLeaseObstacleClearedBounds } from "./getLeaseObstacleClearedBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ExpiringLease.schema";

type CenteredCaptionSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  y: number;
  fontSize: 12 | 14 | 16 | 18;
  needsDockDiagnostic: boolean;
};

function _createCenteredCaptionSlot(
  theme: ResolvedVideoTheme,
  spec: CenteredCaptionSpec,
  obstacles: Readonly<LeaseSceneObstacles>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      EXPIRING_LEASE_ITEM,
      spec.fieldPath,
      spec.text,
      480,
      spec.y,
      850,
      spec.fontSize,
      2,
    ),
    anchor: "middle",
  };
  const diagnostic = spec.needsDockDiagnostic
    ? getLeaseSlotDiagnostic({
        theme,
        shapeNeighbor: createLeaseNeighbor("poolDock", "sketch.shape"),
        motionNeighbor: createLeaseNeighbor(
          "permissionToken",
          "motion.travel.easing",
        ),
      })
    : undefined;
  return {
    ...base,
    availableBounds: getLeaseObstacleClearedBounds(
      base,
      STOCK_TEXT_CANVAS,
      obstacles,
    ),
    ...diagnostic,
  };
}

function _createLifetimeValueSlot(
  value: number,
  theme: ResolvedVideoTheme,
  obstacles: Readonly<LeaseSceneObstacles>,
): SingleLineTextSlot {
  const role = getLeaseNativeValueRole(theme);
  const valueBase: SingleLineTextSlot = {
    item: EXPIRING_LEASE_ITEM,
    slotId: "lifetime.value",
    fieldPath: ["lifetime", "value"],
    tokenPath: "text.graphic.value",
    text: String(value),
    role,
    fontSize: role.fontSize,
    x: 52,
    y: 151,
    width: STOCK_TEXT_CANVAS.width - 52,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
  };
  return {
    ...valueBase,
    availableBounds: getLeaseObstacleClearedBounds(
      valueBase,
      STOCK_TEXT_CANVAS,
      obstacles,
      true,
    ),
    ...getLeaseSlotDiagnostic({
      theme,
      shapeNeighbor: createLeaseNeighbor("holderCollar", "sketch.shape"),
      motionNeighbor: createLeaseNeighbor(
        "permissionToken",
        "motion.travel.easing",
      ),
    }),
  };
}

function _createLifetimeUnitSlot(
  unit: string,
  theme: ResolvedVideoTheme,
  obstacles: Readonly<LeaseSceneObstacles>,
): WrappedTextSlot {
  const unitBase = getStockLabelSlot(
    theme,
    EXPIRING_LEASE_ITEM,
    ["lifetime", "unit"],
    unit,
    86,
    151,
    400,
    14,
    2,
  );
  return {
    ...unitBase,
    availableBounds: getLeaseObstacleClearedBounds(
      unitBase,
      STOCK_TEXT_CANVAS,
      obstacles,
      true,
    ),
    ...getLeaseSlotDiagnostic({
      theme,
      shapeNeighbor: createLeaseNeighbor("holderCollar", "sketch.shape"),
      motionNeighbor: createLeaseNeighbor(
        "permissionToken",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildCenteredCaptionSpecs(
  input: Readonly<Input>,
): CenteredCaptionSpec[] {
  const createSpec = (
    fieldPath: ReadonlyArray<string | number>,
    text: string,
    y: number,
    fontSize: 12 | 14 | 16 | 18,
    needsDockDiagnostic = false,
  ): CenteredCaptionSpec => {
    return { fieldPath, text, y, fontSize, needsDockDiagnostic };
  };
  return [
    createSpec(["permissionLabel"], input.permissionLabel, 52, 18),
    createSpec(["copy", "dock"], input.copy.dock, 486, 16, true),
    createSpec(["copy", "held"], input.copy.held, 550, 16),
    createSpec(["copy", "expired"], input.copy.expired, 550, 16),
    createSpec(["copy", "example"], input.copy.example, 585, 12),
    createSpec(["copy", "unassigned"], input.copy.unassigned, 518, 14),
  ];
}

/**
 * Declares centered lease captions and conditional lifetime slots for
 * `getExpiringLeaseTextSlots`.
 */
export function getLeaseCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: Readonly<LeaseSceneObstacles>,
): TextSlot[] {
  const centeredSlots = _buildCenteredCaptionSpecs(input).map((spec) => {
    return _createCenteredCaptionSlot(theme, spec, obstacles);
  });
  if (!input.showLifetime) {
    return centeredSlots;
  }
  return [
    ...centeredSlots,
    _createLifetimeValueSlot(input.lifetime.value, theme, obstacles),
    _createLifetimeUnitSlot(input.lifetime.unit, theme, obstacles),
  ];
}
