import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  index: number;
  bounds: StockTextRectangle;
  x: number;
  y: number;
  fill: string;
  role: ResolvedTypeStyle;
};

/** Fits the case ordinal inside its painted histogram segment. */
export function HistogramOrdinal({
  index,
  bounds,
  x,
  y,
  fill,
  role,
}: Readonly<Props>): ReactNode {
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `cases.${index}.segment`,
        fieldPath: ["cases", index],
        bounds,
      }}
    >
      <text
        x={x}
        y={y}
        fontFamily={role.fontFamily}
        fontWeight={role.fontWeight}
        fontSize={role.fontSize}
        fill={fill}
        textAnchor="middle"
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
