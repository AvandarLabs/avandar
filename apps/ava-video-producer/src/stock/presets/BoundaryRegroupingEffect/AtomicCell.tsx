import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCellRoomsFromCell } from "./getCellRoomsFromCell";
import { GRID } from "./groupingPlaces";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = {
  cell: Input["cells"][number];
  index: number;
  showValues: boolean;
  /** The type of the names and of the values, the same in every square. */
  types: Record<"label" | "values", RoomyType>;
};

/** A square with its name and value. Nothing about it ever changes. */
export function AtomicCell(props: Readonly<Props>): ReactNode {
  const { cell, index, showValues, types } = props;
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const bounds = {
    x: GRID.x + cell.column * GRID.cell,
    y: GRID.y + cell.row * GRID.cell,
    width: GRID.cell,
    height: GRID.cell,
  };
  const rooms = getCellRoomsFromCell(cell);
  const label = { x: bounds.x + 10, card: "surface" } as const;
  return (
    <g>
      <SteadyRect
        data-atomic-cell={cell.id}
        {...bounds}
        fill={color.surface}
        stroke={color.line}
      />
      <RoomyLabel
        {...rooms.label}
        {...label}
        type={types.label}
        fit={{
          slotId: `cells.${index}.label`,
          fieldPath: ["cells", index, "label"],
          bounds,
        }}
      />
      {showValues ? (
        <RoomyLabel
          {...rooms.values}
          {...label}
          type={types.values}
          fit={{
            slotId: `cells.${index}.values`,
            fieldPath: ["cells", index, "records"],
            bounds,
          }}
        />
      ) : undefined}
    </g>
  );
}
