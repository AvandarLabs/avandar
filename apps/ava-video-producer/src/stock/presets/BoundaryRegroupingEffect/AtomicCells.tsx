import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { AtomicCell } from "./AtomicCell";
import { getCellRoomsFromCell } from "./getCellRoomsFromCell";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

/** The squares that both groupings divide among their zones. */
export function AtomicCells({ input }: Readonly<{ input: Input }>): ReactNode {
  const rooms = input.cells.map(getCellRoomsFromCell);
  const types = {
    label: useFittingType({
      step: "3xs",
      rooms: rooms.map(({ label }) => {
        return label;
      }),
    }),
    values: useFittingType({
      step: "xs",
      rooms: rooms.map(({ values }) => {
        return values;
      }),
    }),
  };
  return (
    <g>
      {input.cells.map((cell, index) => {
        return (
          <AtomicCell
            key={cell.id}
            {...{ cell, index, types }}
            showValues={input.showCellValues}
          />
        );
      })}
    </g>
  );
}
