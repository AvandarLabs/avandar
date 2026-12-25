import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FLOOR_Y, LOCKER } from "../rehearsalLayout.constants";
import type { ReactNode } from "react";

type Props = { accent: string };

/** The locker's side walls and floor, seen from the front. */
const WALL = 4;
const SHELF_Y = 268;
/** The books on the shelf, from their left edges, with their heights. */
const BOOKS = [
  { x: 382, height: 34 },
  { x: 396, height: 28 },
  { x: 410, height: 37 },
];
const BOOK_WIDTH = 11;
/** The bag that hangs from a hook under the shelf. */
const BAG = "M406 268 V292 M394 304 V292 H418 V304 M384 304 H428 V356 H384 Z";

/** The shelf with books and the bag on its hook that an open door shows. */
export function LockerInside({ accent }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("default");
  const right = LOCKER.x + LOCKER.width;
  const books = BOOKS.map(({ x, height }) => {
    const top = SHELF_Y - height;
    return `M${x} ${SHELF_Y} V${top} H${x + BOOK_WIDTH} V${SHELF_Y}`;
  }).join(" ");
  return (
    <g>
      <rect
        x={LOCKER.x + WALL}
        y={LOCKER.top + WALL}
        width={LOCKER.width - 2 * WALL}
        height={FLOOR_Y - LOCKER.top - 2 * WALL}
        fill={color.ground}
      />
      <g data-locker-inside="">
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${LOCKER.x + WALL} ${SHELF_Y} H${right - WALL} ${books} ${BAG}`,
          }}
          profile={sketch.shape}
          stroke={quiet}
          strokeWidth={strokeWidth}
        />
      </g>
    </g>
  );
}
