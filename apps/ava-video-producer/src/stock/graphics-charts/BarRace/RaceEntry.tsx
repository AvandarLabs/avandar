import { BarCallout } from "./BarCallout";
import { BarGlyph } from "./BarGlyph";
import { BarLeader } from "./BarLeader";
import { BarShape } from "./BarShape";
import type { RaceBar } from "./BarRace.types";
import type { BarDrawing, RaceLineWidths } from "./raceGeometry/getRaceDrawing";
import type { CalloutType } from "./useCalloutType";
import type { ReactNode } from "react";

type Props = {
  id: string;
  bar: RaceBar;
  barIndex: number;
  drawing: BarDrawing;
  color: string;
  widths: RaceLineWidths;
  type: CalloutType;
};

/** One bar with its mark, and the line that leads to its name and value. */
export function RaceEntry({
  id,
  bar,
  barIndex,
  drawing,
  color,
  widths,
  type,
}: Readonly<Props>): ReactNode {
  const shared = { barIndex, color };
  return (
    <g>
      <BarGlyph place="origin" {...shared} {...drawing.originGlyph} />
      <BarShape tickWidth={widths.tick} {...shared} {...{ id, drawing }} />
      <BarLeader leader={drawing.leader} width={widths.leader} {...shared} />
      <BarCallout
        y={drawing.slotY}
        value={drawing.value}
        {...shared}
        {...{ bar, type }}
      />
    </g>
  );
}
