import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Props as SourceProps } from "./CoordinateRowSourceShared.types";
import type { ReactNode } from "react";

type Props = { row: SourceProps["row"]; y: number };

/** Paints the source row's reference to the plotted representative. */
export function RowReference({ row, y }: Readonly<Props>): ReactNode {
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { index } = row;
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `rows.${index}.reference`,
        fieldPath: ["rows", index, "id"],
      }}
    >
      <text
        data-plotted-key-reference={row.representativeIndex + 1}
        x={472}
        y={y + 4}
        fontFamily={data.fontFamily}
        fontWeight={data.fontWeight}
        fontSize={data.fontSize}
        fill={data.color}
      >{`→${row.representativeIndex + 1}`}</text>
    </MeasuredSvgText>
  );
}
