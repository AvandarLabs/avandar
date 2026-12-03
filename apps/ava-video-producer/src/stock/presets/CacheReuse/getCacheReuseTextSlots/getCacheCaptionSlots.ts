import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  CACHE_PANEL_Y,
  CACHE_REUSE_ITEM,
  createCacheNeighbor,
  getCacheSlotDiagnostic,
  getCacheStrokeHalf,
  ORIGIN_X,
  REQUESTER_HEIGHT,
  REQUESTER_Y,
  RESPONSE_DIVIDER_Y,
} from "../CacheReuseTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CacheReuse.schema";

type CaptionSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildRequestLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      CACHE_REUSE_ITEM,
      ["request", "label"],
      input.request.label,
      40,
      64,
      880,
      24,
      2,
    ),
    availableBounds: {
      x: 0,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.min(REQUESTER_Y, CACHE_PANEL_Y) - BOX_HALF_STROKE,
    },
    ...getCacheSlotDiagnostic({
      theme,
      boxNeighbor: createCacheNeighbor("cache.panel", "sketch.box"),
      motionNeighbor: createCacheNeighbor("cache.scene", "motion.reveal"),
      includeReveal: true,
    }),
  };
}

function _buildPathLabelSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (!input.showPathLabels) {
    return [];
  }
  const top = REQUESTER_Y + REQUESTER_HEIGHT + BOX_HALF_STROKE;
  const bottom = RESPONSE_DIVIDER_Y - BOX_HALF_STROKE;
  const right = ORIGIN_X - getCacheStrokeHalf(theme, "default");
  const phases = [
    ["miss", input.pathLabels.miss],
    ["store", input.pathLabels.store],
    ["hit", input.pathLabels.hit],
  ] as const;
  return phases.map(([phase, text]) => {
    return {
      ...getStockLabelSlot(
        theme,
        CACHE_REUSE_ITEM,
        ["pathLabels", phase],
        text,
        40,
        390,
        310,
        16,
        3,
      ),
      availableBounds: {
        x: 0,
        y: top,
        width: Math.max(0.01, right),
        height: Math.max(0.01, bottom - top),
      },
      ...getCacheSlotDiagnostic({
        theme,
        boxNeighbor: createCacheNeighbor("origin.panel", "sketch.box"),
        shapeNeighbor: createCacheNeighbor("response.divider", "sketch.shape"),
        motionNeighbor: createCacheNeighbor("cache.scene", "motion.reveal"),
        includeReveal: true,
      }),
    };
  });
}

/**
 * Declares `request.label` and conditional `pathLabels.{miss,store,hit}`
 * slots for `getCacheReuseTextSlots`.
 */
export function getCacheCaptionSlots({
  input,
  theme,
}: Readonly<CaptionSlotsOptions>): WrappedTextSlot[] {
  return [
    _buildRequestLabelSlot(input, theme),
    ..._buildPathLabelSlots(input, theme),
  ];
}
