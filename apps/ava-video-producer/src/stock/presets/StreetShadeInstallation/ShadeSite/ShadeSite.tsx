import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { ShadeSiteLight } from "./ShadeSiteLight";
import { ShadeStrip } from "./ShadeStrip";
import type { ShadeRow } from "../getShadeLayoutFromInput";
import type { Input } from "../StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  row: ShadeRow;
  frame: number;
  accent: string;
};

const { bar } = SHADE_PLACES;

/** The whole area of a site as one bar: old shade, new shade and the rest. */
export function ShadeSite({
  input,
  index,
  row: { barY: y, keys },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { id, existingShadeM2, areaM2 } = input.zones[index];
  return (
    <g data-zone={index} data-zone-id={id}>
      <SteadyRect
        data-ground={index}
        {...{ ...bar, y, strokeWidth }}
        fill={color.surface}
        stroke={color.line}
      />
      <rect
        data-existing={index}
        x={bar.x}
        y={y}
        width={(existingShadeM2 / areaM2) * bar.width}
        height={bar.height}
        fill={color.accentAlt}
        fillOpacity={scales.wash(atomic.opacity["30"])}
      />
      {keys.map((key) => {
        return (
          <ShadeStrip
            key={key.index}
            {...{ input, frame, y }}
            index={key.index}
          />
        );
      })}
      {keys.length > 0 ? (
        <ShadeSiteLight {...{ index, y, frame, accent }} />
      ) : undefined}
    </g>
  );
}
