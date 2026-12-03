import { Text } from "../../graphics-common/Text";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useTriageTextSlots } from "./TriageTextSlotsContext";
import type { ReactNode } from "react";

const RULER_NAMES = ["west", "east", "north", "south"] as const;

/** Renders the schematic coordinate ruler ticks for `CoordinateGraticule`. */
export function CoordinateGraticuleRulers(): ReactNode {
  const slots = useTriageTextSlots();
  return (
    <>
      {RULER_NAMES.map((name) => {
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
      })}
    </>
  );
}
