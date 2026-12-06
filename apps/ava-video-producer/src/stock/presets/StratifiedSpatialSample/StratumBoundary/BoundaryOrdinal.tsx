import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Props } from "./StratumBoundaryShared.types";
import type { ReactNode } from "react";

/** Fits the stratum number at the map edge next to its boundary guide. */
export function BoundaryOrdinal({
  index,
  color,
}: Readonly<Pick<Props, "index" | "color">>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const data = tokens.text.graphic.data;
  const typography = {
    fontSize: data.fontSize,
    fontFamily: data.fontFamily,
    fontWeight: data.fontWeight,
  };
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `strata.${index}.boundaryKey`,
        fieldPath: ["strata", index, "polygon"],
      }}
    >
      <text
        x={70 + index * 120}
        y={468}
        textAnchor="middle"
        fill={color}
        {...typography}
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
