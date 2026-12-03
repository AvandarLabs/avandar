import { getBufferMapBounds } from "../getBufferMapGeometry";
import { getBufferSourceFieldIds } from "./getBufferSourceFieldIds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DistanceBufferEnvelope.schema";

type MapClearance = {
  availableBounds: StockTextRectangle;
  unsupportedGeometry: TextSlot["unsupportedGeometry"];
};

function _mapClearance(
  input: Input,
  theme: ResolvedVideoTheme,
  isBelow = false,
): MapClearance {
  const bounds = getBufferMapBounds(input, theme);
  return {
    availableBounds: isBelow
      ? { x: 45, y: bounds.bottom, width: 915, height: 600 - bounds.bottom }
      : { x: 40, y: 0, width: 376, height: bounds.top },
    unsupportedGeometry: _roughMap(theme),
  };
}

function _roughMap(theme: ResolvedVideoTheme): TextSlot["unsupportedGeometry"] {
  return theme.semantic.sketch.box.roughness ||
    theme.semantic.sketch.shape.roughness
    ? "rough-shape"
    : undefined;
}

function _withMapColumnClearance(
  input: Input,
  theme: ResolvedVideoTheme,
  slots: readonly TextSlot[],
): readonly TextSlot[] {
  const sources = new Set(
    input.locations.flatMap((_, index) => {
      return getBufferSourceFieldIds(input, index);
    }),
  );
  const x = Math.max(440, getBufferMapBounds(input, theme).right);
  return slots.map((slot) => {
    return sources.has(slot.slotId)
      ? {
          ...slot,
          availableBounds: { x, y: 0, width: 678 - x, height: 600 },
          unsupportedGeometry: _roughMap(theme),
        }
      : slot;
  });
}

/** Applies the shared fixed-map paint envelope to neighboring text. */
export const BufferMapClearanceHelpers = {
  /** Returns the header or footer clearance beside the fixed map marks. */
  getClearance: _mapClearance,
  /** Reserves the complete fixed map and ruler envelope beside source rows. */
  withColumnClearance: _withMapColumnClearance,
};
