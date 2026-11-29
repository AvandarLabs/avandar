import { propEq } from "@avandar/utils";
import { getBoundsFromEdges } from "../../../../textMetrics/getBoundsFromEdges";
import { getUnionFromBounds } from "../../../../textMetrics/getUnionFromBounds";
import { getTextStyleFromTypeStyle } from "../../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getRegistrationReferenceBottom,
  getRegistrationReferenceClearance,
} from "../getRegistrationReferenceClearance";
import {
  getRegistrationClearanceRelations,
  type RegistrationClearance,
} from "./getRegistrationClearanceRelations";
import type { TextBounds } from "../../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CoordinateFrameRegistration.schema";

function _paint(slot: TextSlot): TextBounds | undefined {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
  });
  if (!measured.ok || measured.value.profile === "classic") {
    return undefined;
  }
  const layout = measured.value.layout;
  const baseline = layout.lines[0]?.baseline ?? 0;
  const stroke = (slot.role.strokeWidth ?? 0) / 2;
  return (
    getUnionFromBounds(
      layout.lines.flatMap((line) => {
        const ink = line.run.inkBounds;
        if (!ink) {
          return [];
        }
        const offset =
          slot.anchor === "middle"
            ? line.run.advance / 2
            : slot.anchor === "end"
              ? line.run.advance
              : 0;
        return [
          getBoundsFromEdges({
            xMin: slot.x - offset + ink.xMin - stroke,
            xMax: slot.x - offset + ink.xMax + stroke,
            yMin: slot.y + line.baseline - baseline + ink.yMin - stroke,
            yMax: slot.y + line.baseline - baseline + ink.yMax + stroke,
            round: true,
          }),
        ];
      }),
    ) ?? undefined
  );
}

function _legacyNeighbors(
  slots: readonly TextSlot[],
  relation: RegistrationClearance,
): readonly TextSlot[] {
  const neighborIds = new Set([
    ...(relation.above ?? []),
    ...(relation.below ?? []),
    ...(relation.left ?? []),
    ...(relation.right ?? []),
  ]);
  return slots.filter((entry) => {
    if (!neighborIds.has(entry.slotId)) {
      return false;
    }
    const style = getTextStyleFromTypeStyle({
      role: entry.role,
      sizePx: entry.fontSize,
      defaultLineHeight: 1.3,
    });
    return style.ok && style.value.profile === "classic";
  });
}

function _availableBounds(
  region: NonNullable<TextSlot["availableBounds"]>,
  relation: RegistrationClearance,
  bounds: ReadonlyMap<string, TextBounds | undefined>,
): NonNullable<TextSlot["availableBounds"]> {
  const edges = (
    ids: readonly string[] | undefined,
    edge: "xMin" | "xMax" | "yMin" | "yMax",
  ) => {
    return (ids ?? []).flatMap((id) => {
      if (!bounds.has(id)) {
        throw new Error(`Missing registration neighbor ${id}`);
      }
      const bound = bounds.get(id);
      return bound ? [bound[edge]] : [];
    });
  };
  const x = Math.max(region.x, ...edges(relation.left, "xMax"));
  const y = Math.max(region.y, ...edges(relation.above, "yMax"));
  return {
    x,
    y,
    width:
      Math.min(region.x + region.width, ...edges(relation.right, "xMin")) - x,
    height:
      Math.min(region.y + region.height, ...edges(relation.below, "yMin")) - y,
  };
}

function _withNeighborClearance(
  slots: readonly TextSlot[],
  input: Input,
): readonly TextSlot[] {
  const bounds = new Map(
    slots.map((slot) => {
      return [slot.slotId, _paint(slot)];
    }),
  );
  const relations = getRegistrationClearanceRelations(input);
  return slots.map((slot) => {
    const relation = relations.find(propEq("slotId", slot.slotId));
    if (!relation || !bounds.get(slot.slotId) || !slot.availableBounds) {
      return slot;
    }
    const legacy = _legacyNeighbors(slots, relation);
    if (legacy.length) {
      return {
        ...slot,
        unsupportedGeometry: slot.unsupportedGeometry ?? "legacy-neighbor",
        unsupportedNeighbors: legacy,
      };
    }
    return {
      ...slot,
      availableBounds: _availableBounds(slot.availableBounds, relation, bounds),
    };
  });
}

function _withReferenceClearance(
  slots: readonly TextSlot[],
  input: Input,
  theme: ResolvedVideoTheme,
): readonly TextSlot[] {
  const envelopes = getRegistrationReferenceClearance(input, theme);
  return slots.map((slot) => {
    if (
      !/^landmarks\.\d+\.(number|label)$/.test(slot.slotId) ||
      !slot.availableBounds
    ) {
      return slot;
    }
    const ink = _paint(slot);
    if (!ink) {
      return slot;
    }
    const region = slot.availableBounds;
    const y = Math.max(
      region.y,
      getRegistrationReferenceBottom(ink, envelopes),
    );
    return {
      ...slot,
      availableBounds: { ...region, y, height: region.y + region.height - y },
    };
  });
}

/**
 * Clamps each registration slot's available rectangle against neighboring
 * measured text slots and plotted reference envelopes.
 *
 * Called by `getCoordinateFrameRegistrationTextSlots` after constructing the
 * scene's raw text slots.
 */
export function getRegistrationSlotsWithClearance(
  slots: readonly TextSlot[],
  input: Input,
  theme: ResolvedVideoTheme,
): readonly TextSlot[] {
  return _withReferenceClearance(
    _withNeighborClearance(slots, input),
    input,
    theme,
  );
}
