import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CELL_PADDING,
  getColumnWidth,
  GRID_X,
  HEAD,
} from "../gridLayout.constants";
import type { Input } from "../PdfGridReconstruction.schema";
import type { ReactNode } from "react";

/** The first baseline of a head, and where the room under it ends. */
const LINES = { y: 230, bottom: 284, maxLines: 4 };

type Props = { input: Input; region: "source" | "result" };

/** The names of the columns. Only the table draws cells around them. */
export function HeadCells({ input, region }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { columnLabels } = input.grid;
  const cellWidth = getColumnWidth(input);
  const room = { ...LINES, width: cellWidth - 2 * CELL_PADDING };
  const type = useRoomyType({
    step: "3xs",
    rooms: columnLabels.map((text) => {
      return { ...room, text };
    }),
  });
  return columnLabels.map((text, columnIndex) => {
    const x = GRID_X[region] + columnIndex * cellWidth;
    return (
      <g key={`column-${columnIndex}-${text}`} data-column-head={region}>
        {region === "result" ? (
          <SteadyRect
            data-result-head={columnIndex}
            {...{ x, y: HEAD.y, width: cellWidth, height: HEAD.height }}
            fill="none"
            stroke={color.line}
            strokeWidth={strokeWidth}
          />
        ) : undefined}
        <RoomyLabel
          {...{ ...room, text, type }}
          x={x + CELL_PADDING}
          card={region === "source" ? "surface" : undefined}
          fit={{
            slotId: `grid.${region}.columns.${columnIndex}`,
            fieldPath: ["grid", "columnLabels", columnIndex],
            bounds: {
              x: x + 0.5,
              y: HEAD.y + 0.5,
              width: cellWidth - 1,
              height: HEAD.height - 1,
            },
          }}
        />
      </g>
    );
  });
}
