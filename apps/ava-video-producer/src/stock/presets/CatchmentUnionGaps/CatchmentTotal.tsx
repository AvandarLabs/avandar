import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { BadgeOutline } from "./BadgeOutline";
import { CatchmentCount } from "./CatchmentCount";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Part = "words" | "figure" | "unit";
type Props = {
  field: "covered" | "uncovered" | "total";
  measure: Input["measure"];
  x: number;
  accent: string;
  rooms: Record<Part, LabelRoom>;
  types: Record<Part, RoomyType>;
  isCounted: boolean;
  isHatched: boolean;
};

const MARKS = {
  covered: "covered",
  uncovered: "outside",
  total: undefined,
} as const;
/** The room of the mark before the words. */
const INDENT = 20;
/** The room of one total, up to the next one or the edge. */
const COLUMN_WIDTH = 302;
const RIGHT_EDGE = 942;

/** The words for a mark after a small one, and later their count. */
export function CatchmentTotal({
  field,
  measure,
  x,
  accent,
  rooms: { words, figure, unit },
  types,
  isCounted,
  isHatched,
}: Readonly<Props>): ReactNode {
  const mark = MARKS[field];
  const textX = mark ? x + INDENT : x;
  const right = Math.min(x + COLUMN_WIDTH, RIGHT_EDGE);
  return (
    <g>
      {mark ? (
        <g data-mark-swatch={field}>
          <BadgeOutline
            {...{ accent, mark, isHatched }}
            x={x + 8}
            y={words.y - 4}
            radius={6.5}
            on="ground"
          />
        </g>
      ) : undefined}
      <RoomyLabel
        {...words}
        x={textX}
        type={types.words}
        fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
      />
      {isCounted ? (
        <CatchmentCount
          {...{ field, measure, figure, unit, types, right }}
          x={textX}
        />
      ) : undefined}
    </g>
  );
}
