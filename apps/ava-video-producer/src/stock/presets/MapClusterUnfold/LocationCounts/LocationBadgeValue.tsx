import { PaintedSvgText } from "../../../graphics-common/PaintedSvgText/PaintedSvgText";
import { getStockRawSlot } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCATION_BADGE_RADIUS, MAP_PLOT } from "../MapClusterUnfold.constants";
import type { ReactNode } from "react";

/** The largest type size of a figure in a ring, by the size of the ring. */
const LARGEST_FIGURE = 1.3;
/** From a baseline to the middle of figures, as a share of the type size. */
const FIGURE_MIDDLE = 1 / 3;

type Props = {
  location: { x: number; y: number };
  text: string;
  slotId: string;
  pointIndex: number;
  envelopeTexts?: readonly string[];
  strokeWidth: number;
  shouldPaint?: boolean;
  /** The data text role's color by default. */
  color?: string;
};

function _getBadgeBounds({
  centerX,
  centerY,
  halfStroke,
}: Readonly<{ centerX: number; centerY: number; halfStroke: number }>) {
  const inset = (LOCATION_BADGE_RADIUS - halfStroke) / Math.SQRT2;
  const x = Math.max(centerX - inset, MAP_PLOT.x + halfStroke);
  const y = Math.max(centerY - inset, MAP_PLOT.y + halfStroke);
  return {
    x,
    y,
    width:
      Math.min(centerX + inset, MAP_PLOT.x + MAP_PLOT.width - halfStroke) - x,
    height:
      Math.min(centerY + inset, MAP_PLOT.y + MAP_PLOT.height - halfStroke) - y,
  };
}

function _getBadgeSlot({
  props: { location, text, slotId, pointIndex, envelopeTexts, strokeWidth },
  theme,
  fontSize,
}: Readonly<{
  props: Readonly<Props>;
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
  fontSize: number;
}>) {
  const { sketch } = theme.semantic;
  const slot = getStockRawSlot(theme, {
    item: "map-cluster-unfold",
    slotId,
    fieldPath: ["points", pointIndex],
    text,
    x: location.x,
    y: location.y + 4,
    width: LOCATION_BADGE_RADIUS * 2,
    anchor: "middle",
    inheritedFamily: true,
    envelopeTexts,
    availableBounds: _getBadgeBounds({
      centerX: location.x,
      centerY: location.y,
      halfStroke: strokeWidth / 2,
    }),
    unsupportedGeometry:
      sketch.shape.roughness || sketch.box.roughness
        ? "rough-shape"
        : undefined,
  });
  // A count that changes between sampled frames is checked at the theme's own
  // size, so that preflight refuses one no ring has room for.
  return envelopeTexts
    ? slot
    : { ...slot, fontSize, role: { ...slot.role, fontSize } };
}

/**
 * Measures count text for `LocationBadge` and reports hidden stationary
 * witnesses from `LocationCounts`. Hidden witnesses emit no SVG.
 */
export function LocationBadgeValue(props: Readonly<Props>): ReactNode {
  const { shouldPaint = true, color } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  if (!shouldPaint && !collector) {
    return null;
  }
  // A theme's largest letters are drawn as large as the ring has room for.
  const fontSize = Math.min(
    data.fontSize,
    (LOCATION_BADGE_RADIUS - props.strokeWidth / 2) * LARGEST_FIGURE,
  );
  const slot = _getBadgeSlot({ props, theme, fontSize });
  const measured = measureSlotForPaint({ collector, slot });
  if (!shouldPaint) {
    return null;
  }
  return (
    <PaintedSvgText fitted={measured} fill={color}>
      <text
        x={slot.x}
        y={props.location.y + fontSize * FIGURE_MIDDLE}
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight={data.fontWeight}
        fill={color ?? data.color}
      >
        {slot.text}
      </text>
    </PaintedSvgText>
  );
}
