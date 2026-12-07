import { GenericText } from "../../../graphics-common/GenericText";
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

function _getBadgeBounds(centerX: number, centerY: number, halfStroke: number) {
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

function _getBadgeSlot(
  {
    location,
    text,
    slotId,
    pointIndex,
    envelopeTexts,
    strokeWidth,
  }: Readonly<Props>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
) {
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
    availableBounds: _getBadgeBounds(location.x, location.y, strokeWidth / 2),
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
  const slot = _getBadgeSlot(props, theme);
  const measured = measureSlotForPaint({ collector, slot });
  if (!shouldPaint || !measured) {
    return null;
  }
  const { x, y, text, slotId, role } = measured.slot;
  return measured.profile === "classic" ? (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fontSize={data.fontSize}
      fontWeight={data.fontWeight}
      fill={data.color}
    >
      {text}
    </text>
  ) : (
    <GenericText
      x={x}
      y={y}
      anchor="middle"
      role={role}
      style={measured.style}
      run={measured.layout.lines[0]?.run}
      slotId={slotId}
    >
      {text}
    </GenericText>
  );
}
