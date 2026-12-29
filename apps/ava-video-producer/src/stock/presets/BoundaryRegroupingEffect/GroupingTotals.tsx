import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { getTotalRooms, type Total } from "./getTotalRooms";
import { GRID, TABLES } from "./groupingPlaces";
import { OverallTotal } from "./OverallTotal";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = { input: Input; records: number; population: number };

/** What all squares add up to, the same number under either grouping. */
export function GroupingTotals({
  input: { copy },
  records,
  population,
}: Readonly<Props>): ReactNode {
  const totals: Total[] = [
    { field: "records", count: records },
    { field: "population", count: population },
  ];
  const name = {
    text: copy.total,
    width: 330,
    maxLines: 4,
    y: 512,
    bottom: 594,
  };
  const nameType = useFittingType({ step: "xs", rooms: [name] });
  const [first, second] = totals.map((total) => {
    return getTotalRooms({ total, copy });
  });
  const types = {
    count: useFittingType({ step: "xl", rooms: [first.count, second.count] }),
    word: useFittingType({ step: "3xs", rooms: [first.word, second.word] }),
  };
  return (
    <g>
      <RoomyLabel
        {...name}
        x={GRID.x}
        type={nameType}
        fit={{ slotId: "copy.total", fieldPath: ["copy", "total"] }}
      />
      {totals.map(({ field }, index) => {
        return (
          <OverallTotal
            key={field}
            {...{ field, types }}
            rooms={index === 0 ? first : second}
            x={TABLES.x[index]}
          />
        );
      })}
    </g>
  );
}
