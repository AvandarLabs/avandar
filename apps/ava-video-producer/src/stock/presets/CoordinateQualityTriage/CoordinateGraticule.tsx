import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useTriageTextSlots } from "./TriageTextSlotsContext";
import type { ReactNode } from "react";
/** Inclusive latitude and longitude ruler extents remain schematic. */
export function CoordinateGraticule(): ReactNode {
  const slots = useTriageTextSlots();
  const { color, stroke, alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const hairline = shapes.stroke(stroke.hairline);
  return (
    <g>
      <StockRect
        x={50}
        y={180}
        width={340}
        height={210}
        fill="none"
        stroke={color.line}
        strokeWidth={hairline}
      />
      {[0, 1, 2, 3, 4].map((index) => {
        return (
          <SketchedShape
            key={index}
            shape={{
              kind: "path",
              d: `M${50 + index * 85} 180 V390 M50 ${180 + index * 52.5} H390`,
            }}
            profile={sketch.shape}
            stroke={color.line}
            strokeOpacity={alpha.guide}
            strokeWidth={hairline}
          />
        );
      })}
      {_rulers(slots)}
    </g>
  );
}

function _rulers(slots: ReturnType<typeof useTriageTextSlots>): ReactNode {
  return (["west", "east", "north", "south"] as const).map((name) => {
    const slot = getGeospatialRawTextSlot(slots, `ticks.${name}`);
    return (
      <Text
        key={name}
        slotContext={slot}
        x={slot.x}
        y={slot.y}
        role="data"
        anchor={slot.anchor}
      >
        {slot.text}
      </Text>
    );
  });
}
