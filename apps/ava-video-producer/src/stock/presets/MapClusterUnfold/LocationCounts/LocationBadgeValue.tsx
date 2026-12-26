import { PaintedSvgText } from "../../../graphics-common/PaintedSvgText/PaintedSvgText";
import { getStockRawSlot } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCATION_BADGE_RADIUS, MAP_PLOT } from "../MapClusterUnfold.constants";
import type { ReactNode } from "react";

type Props = {
  location: { x: number; y: number };
  text: string;
  slotId: string;
  pointIndex: number;
  envelopeTexts?: readonly string[];
  strokeWidth: number;
  shouldPaint?: boolean;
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
}: Readonly<{
  props: Readonly<Props>;
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
}>) {
  const { sketch } = theme.semantic;
  return getStockRawSlot(theme, {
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
}

/**
 * Measures count text for `LocationBadge` and reports hidden stationary
 * witnesses from `LocationCounts`. Hidden witnesses emit no SVG.
 */
export function LocationBadgeValue(props: Readonly<Props>): ReactNode {
  const { shouldPaint = true } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  if (!shouldPaint && !collector) {
    return null;
  }
  const slot = _getBadgeSlot({ props, theme });
  const measured = measureSlotForPaint({ collector, slot });
  if (!shouldPaint) {
    return null;
  }
  return (
    <PaintedSvgText fitted={measured}>
      <text
        x={slot.x}
        y={slot.y}
        textAnchor="middle"
        fontSize={data.fontSize}
        fontWeight={data.fontWeight}
        fill={data.color}
      >
        {slot.text}
      </text>
    </PaintedSvgText>
  );
}
