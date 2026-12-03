import { getBoundsFromEdges } from "../../textMetrics/getBoundsFromEdges";
import { getTextBoundsFromRun } from "../../textMetrics/getTextBoundsFromRun";
import { getUnionFromBounds } from "../../textMetrics/getUnionFromBounds";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type { TextBounds } from "../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
  WrappedTextSlot,
  StockTextRectangle,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "./FitText/wrapTextToLines";

/** Authored directional neighbors for local stock text clearance. */
export type StockTextNeighbors = Readonly<{
  slotId: string;
  above?: readonly string[];
  below?: readonly string[];
  left?: readonly string[];
  right?: readonly string[];
}>;
/** Fixed viewBox shared by the stock preset producers and drawing. */
export const STOCK_TEXT_CANVAS = {
  x: 0,
  y: 0,
  width: 960,
  height: 600,
} as const;
/** Declares normalized fixed-size labels for stock preset consumers. */
export function getStockLabelSlot(
  theme: ResolvedVideoTheme,
  item: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: FitTextSize,
  maxLines: number,
): WrappedTextSlot {
  return {
    item,
    slotId: fieldPath.join("."),
    fieldPath,
    tokenPath: "text.graphic.data",
    text,
    role: theme.semantic.text.graphic.data,
    x,
    y,
    width,
    fontSize,
    maxLines,
    normalizeWhitespace: true,
    breakLongWords: true,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}
/** Declares raw SVG attributes, including explicit inherited family policy. */
export function getStockRawSlot(
  theme: ResolvedVideoTheme,
  options: Omit<
    SingleLineTextSlot,
    "role" | "fontSize" | "policy" | "tokenPath" | "classicValidation"
  > &
    Readonly<{
      roleName?: "body" | "data" | "question";
      inheritedFamily?: boolean;
      nativeAttributes?: boolean;
    }>,
): SingleLineTextSlot {
  const {
    roleName = "data",
    inheritedFamily = false,
    nativeAttributes = false,
    ...slot
  } = options;
  const selected = theme.semantic.text.graphic[roleName];
  const body = theme.semantic.text.graphic.body;
  const family = inheritedFamily ? body : selected;
  const role =
    inheritedFamily || nativeAttributes
      ? {
          ...selected,
          fontId: family.fontId,
          fontFamily: family.fontFamily,
          fontStyle: undefined,
          letterSpacing: undefined,
          textTransform: undefined,
          fontVariantNumeric: undefined,
          strokeWidth: undefined,
          alpha: 1,
        }
      : selected;
  return {
    ...slot,
    role,
    fontSize: role.fontSize,
    policy: "single-line",
    tokenPath: `text.graphic.${roleName}`,
    classicValidation: { policy: "unbounded" },
    availableBounds: slot.availableBounds ?? STOCK_TEXT_CANVAS,
  };
}
/** Selects a declared slot without losing the producer's source identity. */
export function getStockTextSlot(
  slots: readonly TextSlot[],
  slotId: string,
): TextSlot {
  const slot = slots.find((candidate) => {
    return candidate.slotId === slotId;
  });
  if (!slot) {
    throw new Error(`Missing geospatial text slot ${slotId}`);
  }
  return slot;
}
/** Selects a single-line slot for raw or literal data drawing consumers. */
export function getStockRawTextSlot(
  slots: readonly TextSlot[],
  slotId: string,
): SingleLineTextSlot {
  const slot = getStockTextSlot(slots, slotId);
  if (slot.policy !== "single-line") {
    throw new Error(`Expected raw geospatial slot ${slotId}`);
  }
  return slot;
}
/** Measures every anchored paint state for declared local neighbors. */
export function getStockTextPaint(slot: TextSlot): TextBounds | undefined {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return (
    getUnionFromBounds(
      texts.flatMap((text) => {
        const paint = _getPaint({
          ...slot,
          text,
          envelopeTexts: undefined,
        });
        return paint ? [paint] : [];
      }),
    ) ?? undefined
  );
}
function _getPaint(slot: TextSlot): TextBounds | undefined {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (!measured.ok || measured.value.profile === "classic") {
    return undefined;
  }
  const layout = measured.value.layout;
  const baseline = layout.lines[0]?.baseline ?? 0;
  const stroke = (slot.role.strokeWidth ?? 0) / 2;
  return (
    getUnionFromBounds(
      layout.lines
        .filter((line) => {
          return line.run.graphemes.length > 0;
        })
        .map((line) => {
          const bounds = getTextBoundsFromRun({
            run: line.run,
            anchor: slot.anchor ?? "start",
            baseline: slot.y + line.baseline - baseline,
          });
          return getBoundsFromEdges({
            xMin: slot.x + bounds.xMin - stroke,
            xMax: slot.x + bounds.xMax + stroke,
            yMin: bounds.yMin - stroke,
            yMax: bounds.yMax + stroke,
            round: true,
          });
        }),
    ) ?? undefined
  );
}
/** Applies declared text neighbors using the same pure runs as drawing. */
export function withStockTextClearance<TSlot extends TextSlot>(
  slots: readonly TSlot[],
  relations: readonly StockTextNeighbors[],
): TSlot[] {
  const paints = new Map(
    slots.map((slot) => {
      return [slot.slotId, getStockTextPaint(slot)];
    }),
  );
  return slots.map((slot): TSlot => {
    const relation = relations.find((candidate) => {
      return candidate.slotId === slot.slotId;
    });
    if (!relation || !paints.get(slot.slotId) || !slot.availableBounds) {
      return slot;
    }
    const legacy = _getLegacyNeighbors(slots, relation);
    if (legacy.length) {
      return {
        ...slot,
        unsupportedGeometry: slot.unsupportedGeometry ?? "legacy-neighbor",
        unsupportedNeighbors: legacy,
      };
    }
    return {
      ...slot,
      availableBounds: _getRegion(slot.availableBounds, relation, paints),
    };
  });
}
function _getLegacyNeighbors(
  slots: readonly TextSlot[],
  relation: StockTextNeighbors,
): readonly TextSlot[] {
  const neighborIds = new Set([
    ...(relation.above ?? []),
    ...(relation.below ?? []),
    ...(relation.left ?? []),
    ...(relation.right ?? []),
  ]);
  return slots.filter((candidate) => {
    if (!neighborIds.has(candidate.slotId)) {
      return false;
    }
    const style = getTextStyleFromTypeStyle({
      role: candidate.role,
      sizePx: candidate.fontSize,
      defaultLineHeight: 1.3,
    });
    return style.ok && style.value.profile === "classic";
  });
}
function _getRegion(
  region: StockTextRectangle,
  relation: StockTextNeighbors,
  paints: ReadonlyMap<string, TextBounds | undefined>,
): StockTextRectangle {
  const edges = (
    ids: readonly string[] | undefined,
    edge: "xMin" | "xMax" | "yMin" | "yMax",
  ) => {
    return (ids ?? []).flatMap((id) => {
      if (!paints.has(id)) {
        throw new Error(`Missing geospatial neighbor ${id}`);
      }
      const bounds = paints.get(id);
      return bounds ? [bounds[edge]] : [];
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
