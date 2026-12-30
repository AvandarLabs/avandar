import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { KEY, ROWS } from "../triagePlaces.constants";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { row: TriagedRow; y: number };

/**
 * The room up to the row's name, how much of it an em takes, and the room from
 * the baseline up to the line over the row.
 */
const ROOM = { width: 34, ems: 1.8, above: 12.5 } as const;

/** Which point on the map a counted row came to, by that point's first key. */
export function RowReference({ row, y }: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { index, representativeIndex } = row;
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `rows.${index}.reference`,
        fieldPath: ["rows", index, "id"],
      }}
    >
      <text
        data-plotted-key-reference={representativeIndex + 1}
        x={ROWS.referenceX}
        y={y + KEY.baseline}
        fontFamily={data.fontFamily}
        fontWeight={data.fontWeight}
        fontSize={Math.min(data.fontSize, ROOM.width / ROOM.ems, ROOM.above)}
        fill={data.color}
      >{`→${representativeIndex + 1}`}</text>
    </MeasuredSvgText>
  );
}
