import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../../geospatial/GeospatialLabels";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { useTriageTextSlots } from "../TriageTextSlotsContext";
import { RowKey } from "./RowKey";
import { RowReference } from "./RowReference";
import type { Props } from "./CoordinateRowSourceShared.types";
import type { ReactNode } from "react";

/**
 * Fixed source identities reserve three lines for each escaped JSON literal.
 */
export function CoordinateRowSource({
  row,
  showValues,
}: Readonly<Props>): ReactNode {
  const slots = useTriageTextSlots();
  const { color, stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const hairline = shapes.stroke(stroke.hairline);
  const y = getGeospatialRawTextSlot(slots, `rows.${row.index}.key`).y - 4;
  return (
    <g data-reason={row.reason}>
      <SketchedShape
        shape={{ kind: "path", d: `M475 ${y - 10} H920` }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={hairline}
      />
      <RowKey row={row} y={y} />
      {row.reason === "plotted" ? <RowReference row={row} /> : undefined}
      <GeospatialLabels slots={slots} ids={[`rows.${row.index}.id`]} />
      {showValues ? (
        <g data-coordinate-value={row.id}>
          <GeospatialLabels
            slots={slots}
            ids={[`rows.${row.index}.latitude`, `rows.${row.index}.longitude`]}
          />
        </g>
      ) : undefined}
    </g>
  );
}
