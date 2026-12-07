import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoordinateRowLabels } from "./CoordinateRowLabels";
import { type Props } from "./CoordinateRowSourceShared.types";
import { RowKey } from "./RowKey";
import type { ReactNode } from "react";
/**
 * Fixed source identities reserve three lines for each escaped JSON literal.
 */
export function CoordinateRowSource({
  row,
  showValues,
}: Readonly<Props>): ReactNode {
  const { color, stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const hairline = shapes.stroke(stroke.hairline);
  const { index } = row;
  const y = 132 + index * 69;
  return (
    <g data-reason={row.reason}>
      <SketchedShape
        shape={{ kind: "path", d: `M475 ${y - 10} H920` }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={hairline}
      />
      <RowKey row={row} y={y} />
      <CoordinateRowLabels {...{ row, showValues, y }} />
    </g>
  );
}
