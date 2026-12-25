import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShelfPlace, READING_PLACES } from "./readingPlaces.constants";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReadingState } from "./useReadingState";
import type { ReactNode } from "react";

type Props = { accent: string; input: Input; state: ReadingState };

/** Half a board, how far it stands out, and the feet of a front shelf. */
const BOARD = { half: 28, foot: 7 };

/** Every line of the shelf, as a path of its own. */
function _listShelfPaths({
  input: { startingShelf: shelf },
  tables,
}: Readonly<{ input: Input; tables: ReadingState["tables"] }>): string[] {
  const boards = tables.map(({ x: tableX }, groupIndex) => {
    const { x, y } = getShelfPlace({ shelf, tableX, groupIndex });
    return { x, y: y + READING_PLACES.shelf.board };
  });
  if (shelf === "front") {
    return boards.map(({ x, y }) => {
      const [left, right] = [x - BOARD.half, x + BOARD.half];
      return `M${left} ${y + BOARD.foot} V${y} H${right} V${y + BOARD.foot}`;
    });
  }
  const [first, last] = [boards[0], boards[boards.length - 1]];
  const postX = first.x + BOARD.half;
  return [
    `M${postX} ${first.y} V${last.y + BOARD.foot}`,
    `M${last.x - BOARD.half} ${last.y} V${last.y + BOARD.foot}`,
    ...boards.map(({ x, y }) => {
      return `M${x - BOARD.half} ${y} H${postX}`;
    }),
  ];
}

/** The shelf that all books start on. It goes once the last one has left. */
export function ReadingShelf({
  accent,
  input,
  state: { shelfOpacity, tables },
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = Math.min(useCappedStroke("default"), 3);
  return shelfOpacity > 0 ? (
    <g data-reading-shelf={input.startingShelf} opacity={shelfOpacity}>
      {_listShelfPaths({ input, tables }).map((d) => {
        return (
          <SteadyShape
            key={d}
            shape={{ kind: "path", d }}
            profile={sketch.shape}
            {...{ stroke, strokeWidth }}
          />
        );
      })}
    </g>
  ) : undefined;
}
