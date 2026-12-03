import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { useClusterTextSlots } from "../ClusterTextSlotsContext";
import type { LocationCountsShared } from "./LocationCountsShared/LocationCountsShared";
import type { ReactNode } from "react";

type Props = {
  location: ReturnType<typeof LocationCountsShared.getLocations>[number];
  accent: string;
  slotId: string;
};

/** A location's member count in a ring at its shared position. */
export function LocationBadge({
  location,
  accent,
  slotId,
}: Readonly<Props>): ReactNode {
  const slots = useClusterTextSlots();
  const slot = {
    ...getGeospatialRawTextSlot(slots, slotId),
    text: String(location.numMembers),
  };
  const { color, stroke, sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-location-count={location.numMembers}>
      <SketchedShape
        shape={{ kind: "circle", cx: location.x, cy: location.y, r: 14 }}
        profile={sketch.shape}
        fill={color.elevated}
        stroke={accent}
        strokeWidth={shapes.stroke(stroke.hairline)}
      />
      <GeospatialRawText slot={slot}>
        <text
          x={slot.x}
          y={slot.y}
          textAnchor="middle"
          fontSize={text.graphic.data.fontSize}
          fontWeight={text.graphic.data.fontWeight}
          fill={text.graphic.data.color}
        >
          {location.numMembers}
        </text>
      </GeospatialRawText>
    </g>
  );
}
