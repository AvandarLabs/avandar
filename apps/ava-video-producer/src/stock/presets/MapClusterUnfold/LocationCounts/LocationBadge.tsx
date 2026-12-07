import { GenericText } from "../../../graphics-common/GenericText";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { getStockRawSlot } from "../../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { LocationCountsShared } from "./LocationCountsShared/LocationCountsShared";
import type { ReactNode } from "react";

type Props = {
  location: ReturnType<typeof LocationCountsShared.getLocations>[number];
  accent: string;
  slotId: string;
  pointIndex: number;
  envelopeTexts?: readonly string[];
};

const BADGE_RADIUS = 14;

/** A location's member count in a ring at its shared position. */
export function LocationBadge(props: Readonly<Props>): ReactNode {
  const { location, accent } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { color, stroke, sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = shapes.stroke(stroke.hairline);
  const slot = _getBadgeSlot({ ...props, halfStroke: strokeWidth / 2 }, theme);
  const measured = measureSlotForPaint({ collector, slot });
  return (
    <g data-location-count={location.numMembers}>
      <SketchedShape
        shape={{
          kind: "circle",
          cx: location.x,
          cy: location.y,
          r: BADGE_RADIUS,
        }}
        profile={sketch.shape}
        fill={color.elevated}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      {_renderBadgeValue(measured, text.graphic.data)}
    </g>
  );
}

type BadgeValueProps = Omit<Props, "accent"> & { halfStroke: number };

function _renderBadgeValue(
  measured: ReturnType<typeof measureSlotForPaint>,
  data: Readonly<ResolvedTypeStyle>,
): ReactNode {
  if (!measured) {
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

function _getBadgeSlot(
  {
    location,
    slotId,
    pointIndex,
    envelopeTexts,
    halfStroke,
  }: Readonly<BadgeValueProps>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
) {
  const { sketch } = theme.semantic;
  return getStockRawSlot(theme, {
    item: "map-cluster-unfold",
    slotId,
    fieldPath: ["points", pointIndex],
    text: String(location.numMembers),
    x: location.x,
    y: location.y + 4,
    width: BADGE_RADIUS * 2,
    anchor: "middle",
    inheritedFamily: true,
    envelopeTexts,
    availableBounds: _getBadgeBounds(location.x, location.y, halfStroke),
    unsupportedGeometry:
      sketch.shape.roughness || sketch.box.roughness
        ? "rough-shape"
        : undefined,
  });
}

function _getBadgeBounds(centerX: number, centerY: number, halfStroke: number) {
  const inset = (BADGE_RADIUS - halfStroke) / Math.SQRT2;
  const x = Math.max(centerX - inset, 48 + halfStroke);
  const y = Math.max(centerY - inset, 140 + halfStroke);
  return {
    x,
    y,
    width: Math.min(centerX + inset, 528 - halfStroke) - x,
    height: Math.min(centerY + inset, 500 - halfStroke) - y,
  };
}
