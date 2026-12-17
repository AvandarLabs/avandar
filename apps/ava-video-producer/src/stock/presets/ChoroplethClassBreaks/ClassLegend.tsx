import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassLegendHeading } from "./ClassLegendHeading";
import { ClassRange } from "./ClassRange";
import { MissingClassKey } from "./MissingClassKey";
import type { Input } from "./ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = {
  scheme: Input["schemes"][number];
  index: number;
  accent: string;
  unitLabel: string;
  noDataLabel: string;
};

function _getLegendBox({
  offset,
  radius,
  stroke,
}: Readonly<{ offset: number; radius: number; stroke: number }>) {
  return {
    left: 542,
    top: 130 + offset,
    width: 370,
    height: 216,
    radius,
    stroke,
  };
}

/** One authored classification legend retains all three distinct categories. */
export function ClassLegend(options: Readonly<Props>): ReactNode {
  const { scheme, index, accent, unitLabel, noDataLabel } = options;
  const { color, stroke, corner, sketch } =
    GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const offset = index * 224;
  const radius = shapes.corner(corner.cell);
  const container = _getLegendBox({
    offset,
    radius: sketch.box.roughness ? 0 : radius,
    stroke: shapes.stroke(stroke.hairline) / 2,
  });
  return (
    <g data-class-legend-index={index}>
      <ClassLegendHeading
        {...{ scheme, index, unitLabel, container, radius }}
      />
      <ClassRange
        lower={scheme.breaks[0]}
        upper={scheme.breaks[1]}
        y={244 + offset}
        color={color.accentAlt}
        {...{ index, container }}
        isFinal={false}
      />
      <ClassRange
        lower={scheme.breaks[1]}
        upper={scheme.breaks[2]}
        y={280 + offset}
        color={accent}
        {...{ index, container }}
        isFinal
      />
      <MissingClassKey
        text={noDataLabel}
        y={318 + offset}
        {...{ index, container }}
      />
    </g>
  );
}
