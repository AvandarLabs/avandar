import { prop, propEq } from "@avandar/utils";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./QueryColumnCacheGrowth.schema";

/** Stock preset identity for Query Column Cache Growth slots. */
export const QUERY_CACHE_ITEM = "query-column-cache-growth";
/** Horizontal width of each cached relation column strip. */
export const CACHE_COLUMN_WIDTH = 168;
/** Top y-coordinate of the cached relation table. */
export const CACHE_TABLE_TOP = 260;
/** Header band height above the first cached relation row. */
export const CACHE_HEADER_HEIGHT = 74;
/** Height of each cached relation data row. */
export const CACHE_ROW_HEIGHT = 44;
/** Ordered set-notation states displayed across the three phases. */
export const SET_NOTATION_STATES = ["R₁ ⊆ C", "R₂ ∖ C", "C ∪ R₂"] as const;

const GRAPHEME_SEGMENTER: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** Scaled stroke and corner dimensions read from the resolved theme. */
export type CacheThemeMetrics = Readonly<{
  tableRadius: number;
  tableHalf: number;
  gridHalf: number;
  missingHalf: number;
  cardRadius: number;
  cardHalf: number;
  checkHalf: number;
  routeHalf: number;
  portRadius: number;
}>;

/** Derived initial, missing, and union columns for pure preflight. */
export type CacheColumnLayout = {
  missingIds: string[];
  original: Input["columns"];
  additions: Input["columns"];
  union: Input["columns"];
  rowCount: number;
};

/** Unsupported-geometry fields attached to query-cache text slots. */
export type CacheSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type CacheDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Splits a raw cell string at eight whole graphemes without adding data. */
export function splitCacheCellLines(value: string): string[] {
  const segments = Array.from(
    GRAPHEME_SEGMENTER.segment(value),
    prop("segment"),
  );
  return [
    segments.slice(0, 8).join(""),
    ...(segments.length > 8 ? [segments.slice(8).join("")] : []),
  ];
}

/** Returns scaled stroke halves and corner radii for query-cache geometry. */
export function getCacheThemeMetrics(
  theme: ResolvedVideoTheme,
): CacheThemeMetrics {
  const tokens = theme.components.QueryColumnCacheGrowth;
  const strokeScale = theme.semantic.stroke.scale;
  const cornerScale = theme.semantic.corner.scale;
  return {
    tableRadius: tokens.tableRadius * cornerScale,
    tableHalf: (tokens.tableStrokeWidth * strokeScale) / 2,
    gridHalf: (tokens.gridStrokeWidth * strokeScale) / 2,
    missingHalf: (tokens.missingStrokeWidth * strokeScale) / 2,
    cardRadius: tokens.cardRadius * cornerScale,
    cardHalf: (tokens.cardStrokeWidth * strokeScale) / 2,
    checkHalf: (tokens.checkWidth * strokeScale) / 2,
    routeHalf: (tokens.routeStrokeWidth * strokeScale) / 2,
    portRadius: tokens.portRadius,
  };
}

/** Derives original, missing, and union columns in authored order. */
export function getCacheColumnLayout(
  input: Readonly<Input>,
): CacheColumnLayout {
  const cachedSet = new Set(input.cachedColumnIds);
  const missingIds = input.requests[1].columnIds.filter((id) => {
    return !cachedSet.has(id);
  });
  const missingSet = new Set(missingIds);
  const original = input.columns.filter(({ id }) => {
    return cachedSet.has(id);
  });
  const additions = input.columns.filter(({ id }) => {
    return missingSet.has(id);
  });
  return {
    missingIds,
    original,
    additions,
    union: [...original, ...additions],
    rowCount: input.columns[0].cells.length,
  };
}

/** Returns original-column indices targeted by the first request's ports. */
export function getFirstRequestPortIndices(
  input: Readonly<Input>,
  layout: Readonly<CacheColumnLayout>,
): number[] {
  return input.requests[0].columnIds
    .map((id) => {
      return layout.original.findIndex(propEq("id", id));
    })
    .filter((targetIndex) => {
      return targetIndex >= 0;
    });
}

/** Returns per-line horizontal stroked ink spans for wrapped or raw slots. */
export function getCacheSlotHorizontalSpans(
  slot: TextSlot,
): Array<{ xMin: number; xMax: number }> {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Returns true when any horizontal ink span overlaps a first-request port. */
export function doesCacheSlotHitAnyPort(
  spans: ReadonlyArray<{ xMin: number; xMax: number }>,
  portIndices: readonly number[],
  metrics: CacheThemeMetrics,
): boolean {
  const portExtent = metrics.portRadius + metrics.routeHalf;
  return portIndices.some((targetIndex) => {
    const portCenterX = 144 + targetIndex * CACHE_COLUMN_WIDTH;
    return spans.some((span) => {
      return (
        span.xMax > portCenterX - portExtent &&
        span.xMin < portCenterX + portExtent
      );
    });
  });
}

/** Returns the port-circle bottom overlapping any slot ink span, or 0. */
export function getCachePortIntrusionBottom(
  slot: TextSlot,
  portIndices: readonly number[],
  metrics: CacheThemeMetrics,
): number {
  const spans = getCacheSlotHorizontalSpans(slot);
  return doesCacheSlotHitAnyPort(spans, portIndices, metrics)
    ? 252 + metrics.portRadius + metrics.routeHalf
    : 0;
}

/** Creates a canonical non-text neighbor identity for cache diagnostics. */
export function createCacheNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: QUERY_CACHE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and travel-easing diagnostics for one
 * `QueryColumnCacheGrowth` slot producer.
 */
export function getCacheSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<CacheDiagnosticOptions>): CacheSlotDiagnostic | undefined {
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}
