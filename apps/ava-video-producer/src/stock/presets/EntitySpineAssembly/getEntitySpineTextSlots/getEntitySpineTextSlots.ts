import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getSortedSpineObservations } from "../EntitySpineTextGeometry";
import { getEntitySpineForegroundSlots } from "./getEntitySpineForegroundSlots";
import { getEntitySpineHeaderSlots } from "./getEntitySpineHeaderSlots";
import { getEntitySpineObservationSlots } from "./getEntitySpineObservationSlots";
import { getEntitySpineRowSlots } from "./getEntitySpineRowSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EntitySpineAssembly.schema";

type EntitySpineSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _clampBottom(slot: TextSlot, limitY: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const top = slot.availableBounds.y;
  const bottom = Math.min(top + slot.availableBounds.height, limitY);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      height: Math.max(0.01, bottom - top),
    },
  };
}

function _clampTop(slot: TextSlot, limitY: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const bottom = slot.availableBounds.y + slot.availableBounds.height;
  const top = Math.max(slot.availableBounds.y, limitY);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      y: top,
      height: Math.max(0.01, bottom - top),
    },
  };
}

function _clampRight(slot: TextSlot, limitX: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const left = slot.availableBounds.x;
  const right = Math.min(left + slot.availableBounds.width, limitX);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      width: Math.max(0.01, right - left),
    },
  };
}

function _clampLeft(slot: TextSlot, limitX: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const right = slot.availableBounds.x + slot.availableBounds.width;
  const left = Math.max(slot.availableBounds.x, limitX);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      x: left,
      width: Math.max(0.01, right - left),
    },
  };
}

function _clampPairVertically2D(
  upper: TextSlot,
  lower: TextSlot,
): [TextSlot, TextSlot] {
  const upperPaint = getStockTextPaint(upper);
  const lowerPaint = getStockTextPaint(lower);
  if (!upperPaint || !lowerPaint) {
    return [upper, lower];
  }
  const upperLines =
    upper.policy === "single-line"
      ? [upperPaint]
      : getStockSlotLineBounds(upper);
  const overlapsX = upperLines.some((line) => {
    return line.xMax > lowerPaint.xMin && line.xMin < lowerPaint.xMax;
  });
  if (!overlapsX) {
    return [upper, lower];
  }
  return [
    _clampBottom(upper, lowerPaint.yMin),
    _clampTop(lower, upperPaint.yMax),
  ];
}

function _clampPairHorizontally2D(
  leftSlot: TextSlot,
  rightSlot: TextSlot,
): [TextSlot, TextSlot] {
  const leftPaint = getStockTextPaint(leftSlot);
  const rightPaint = getStockTextPaint(rightSlot);
  if (!leftPaint || !rightPaint) {
    return [leftSlot, rightSlot];
  }
  const leftLines =
    leftSlot.policy === "single-line"
      ? [leftPaint]
      : getStockSlotLineBounds(leftSlot);
  const rightLines =
    rightSlot.policy === "single-line"
      ? [rightPaint]
      : getStockSlotLineBounds(rightSlot);
  const overlapsY = leftLines.some((leftLine) => {
    return rightLines.some((rightLine) => {
      return leftLine.yMax > rightLine.yMin && leftLine.yMin < rightLine.yMax;
    });
  });
  if (!overlapsY) {
    return [leftSlot, rightSlot];
  }
  return [
    _clampRight(leftSlot, rightPaint.xMin),
    _clampLeft(rightSlot, leftPaint.xMax),
  ];
}

function _updatePair(
  byId: Map<string, TextSlot>,
  firstId: string,
  secondId: string,
  clamp: (first: TextSlot, second: TextSlot) => [TextSlot, TextSlot],
): void {
  const first = byId.get(firstId);
  const second = byId.get(secondId);
  if (!first || !second) {
    return;
  }
  const [nextFirst, nextSecond] = clamp(first, second);
  byId.set(firstId, nextFirst);
  byId.set(secondId, nextSecond);
}

function _apply2DClearances(
  slots: readonly TextSlot[],
  input: Readonly<Input>,
): TextSlot[] {
  const byId = new Map(
    slots.map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  (["copy.before", "copy.after"] as const).forEach((captionId) => {
    _updatePair(byId, captionId, "field.label", _clampPairVertically2D);
    _updatePair(byId, captionId, "field.unit", _clampPairVertically2D);
    input.entities.forEach((_, entityIndex) => {
      _updatePair(
        byId,
        captionId,
        `groups.${entityIndex}.entityId`,
        _clampPairVertically2D,
      );
    });
  });
  input.entities.forEach((_, entityIndex) => {
    _updatePair(
      byId,
      `entities.${entityIndex}.label`,
      `entities.${entityIndex}.result`,
      _clampPairHorizontally2D,
    );
    _updatePair(
      byId,
      `entities.${entityIndex}.id`,
      `entities.${entityIndex}.result`,
      _clampPairHorizontally2D,
    );
  });
  return slots.map((slot) => {
    return byId.get(slot.slotId) ?? slot;
  });
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const fieldRelations: StockTextNeighbors[] = [
    { slotId: "field.label", below: ["field.unit"] },
    { slotId: "field.unit", above: ["field.label"] },
  ];
  const observationRelations: StockTextNeighbors[] = input.showSourceRows
    ? getSortedSpineObservations(input).flatMap(({ originalIndex }) => {
        const id = `observations.${originalIndex}.id`;
        const entityId = `observations.${originalIndex}.entityId`;
        const value = `observations.${originalIndex}.value`;
        return [
          { slotId: id, below: [entityId, value] },
          { slotId: entityId, above: [id], below: [value] },
          { slotId: value, above: [entityId, id] },
        ];
      })
    : [];
  const rowRelations: StockTextNeighbors[] = input.entities.flatMap(
    (_, entityIndex) => {
      const label = `entities.${entityIndex}.label`;
      const id = `entities.${entityIndex}.id`;
      return [
        { slotId: label, below: [id] },
        { slotId: id, above: [label] },
      ];
    },
  );
  return [...fieldRelations, ...observationRelations, ...rowRelations];
}

/**
 * Declares every `EntitySpineAssembly` copy, field header, optional
 * observation card, entity spine row, foreground group header, numeric
 * contribution, and sum slot for `entitySpineAssemblyContract` and
 * `EntitySpineAssembly`.
 */
export function getEntitySpineTextSlots({
  input,
  theme,
}: Readonly<EntitySpineSlotContext>): readonly TextSlot[] {
  const rawSlots: TextSlot[] = [
    ...getEntitySpineHeaderSlots({ input, theme }),
    ...getEntitySpineObservationSlots({ input, theme }),
    ...getEntitySpineRowSlots({ input, theme }),
    ...getEntitySpineForegroundSlots({ input, theme }),
  ];
  const cleared2D = _apply2DClearances(rawSlots, input);
  return withStockTextClearance(cleared2D, _buildRelations(input));
}
