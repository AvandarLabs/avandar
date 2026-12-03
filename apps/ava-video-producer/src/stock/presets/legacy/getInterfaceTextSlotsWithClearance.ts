import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import { getUnionFromBounds } from "../../../textMetrics/getUnionFromBounds";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import type { TextBounds } from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Real adjacent ink edges that bound one interface slot's authored region. */
export type InterfaceTextClearance = Readonly<{
  slotId: string;
  above?: readonly string[];
  below?: readonly string[];
  left?: readonly string[];
  right?: readonly string[];
}>;

function _getPaintedBounds(slot: SingleLineTextSlot): TextBounds | undefined {
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!style.ok || style.value.profile === "classic" || slot.purpose) {
    return undefined;
  }
  const genericStyle = style.value;
  const stroke = (slot.role.strokeWidth ?? 0) / 2;
  return (
    getUnionFromBounds(
      [slot.text, ...(slot.envelopeTexts ?? [])].flatMap((text) => {
        const run = getTextRunFromText({ text, style: genericStyle });
        if (!run.ok || !run.value.inkBounds) {
          return [];
        }
        const bounds = getTextBoundsFromRun({
          run: run.value,
          anchor: slot.anchor ?? "start",
          baseline: slot.y,
        });
        return [
          {
            xMin: bounds.xMin + slot.x - stroke,
            xMax: bounds.xMax + slot.x + stroke,
            yMin: bounds.yMin - stroke,
            yMax: bounds.yMax + stroke,
            width: bounds.width + stroke * 2,
            height: bounds.height + stroke * 2,
          },
        ];
      }),
    ) ?? undefined
  );
}

function _getAvailableBounds(
  slot: SingleLineTextSlot,
  clearance: InterfaceTextClearance,
  bounds: ReadonlyMap<string, TextBounds | undefined>,
): NonNullable<SingleLineTextSlot["availableBounds"]> {
  const authored = slot.availableBounds!;
  const edges = (
    ids: readonly string[] | undefined,
    edge: "xMin" | "xMax" | "yMin" | "yMax",
  ) => {
    return (ids ?? []).flatMap((id) => {
      const neighbor = bounds.get(id);
      if (!bounds.has(id)) {
        throw new Error(`${slot.item}/${slot.slotId}: missing neighbor ${id}`);
      }
      return neighbor ? [neighbor[edge]] : [];
    });
  };
  const x = Math.max(authored.x, ...edges(clearance.left, "xMax"));
  const y = Math.max(authored.y, ...edges(clearance.above, "yMax"));
  return {
    x,
    y,
    width:
      Math.min(authored.x + authored.width, ...edges(clearance.right, "xMin")) -
      x,
    height:
      Math.min(
        authored.y + authored.height,
        ...edges(clearance.below, "yMin"),
      ) - y,
  };
}

function _getLegacyNeighbors(
  clearance: InterfaceTextClearance,
  slots: readonly SingleLineTextSlot[],
): NonNullable<SingleLineTextSlot["unsupportedNeighbors"]> {
  const neighbors = new Set([
    ...(clearance.above ?? []),
    ...(clearance.below ?? []),
    ...(clearance.left ?? []),
    ...(clearance.right ?? []),
  ]);
  return slots.flatMap((slot) => {
    if (!neighbors.has(slot.slotId)) {
      return [];
    }
    const style = getTextStyleFromTypeStyle({
      role: slot.role,
      sizePx: slot.fontSize,
      defaultLineHeight: 1.3,
    });
    return style.ok && style.value.profile === "classic"
      ? [
          {
            item: slot.item,
            slotId: slot.slotId,
            fieldPath: slot.fieldPath,
            tokenPath: slot.tokenPath,
          },
        ]
      : [];
  });
}

/**
 * Intersects authored interface rectangles with actual neighboring text ink.
 * Complete counter witnesses reserve every animated state. Classic geometry
 * stays untouched and retains each slot's independent admission policy.
 */
export function getInterfaceTextSlotsWithClearance(
  slots: readonly SingleLineTextSlot[],
  clearances: readonly InterfaceTextClearance[],
): readonly SingleLineTextSlot[] {
  const bounds = new Map(
    slots.map((slot) => {
      return [slot.slotId, _getPaintedBounds(slot)];
    }),
  );
  return slots.map((slot) => {
    const clearance = clearances.find((entry) => {
      return entry.slotId === slot.slotId;
    });
    if (!clearance || !bounds.get(slot.slotId) || !slot.availableBounds) {
      return slot;
    }
    const legacyNeighbors = _getLegacyNeighbors(clearance, slots);
    if (legacyNeighbors.length) {
      return {
        ...slot,
        unsupportedGeometry: slot.unsupportedGeometry ?? "legacy-neighbor",
        unsupportedNeighbors: legacyNeighbors,
      };
    }
    return {
      ...slot,
      availableBounds: _getAvailableBounds(slot, clearance, bounds),
    };
  });
}
