import { useCopyFill } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  radius: number;
  /** The heaviest line that the number inside leaves free. */
  freeLine: number;
  isHatched: boolean;
};

/** The heaviest line, so that marks of two rows stay apart. */
const HEAVIEST = 2;
/** A square looks larger than a circle of its size, and is this much less. */
const SMALLER = 0.5;
/** The hatch of a badge with a radius of one, in two corners. */
const HATCH: ReadonlyArray<readonly [number, number, number, number]> = [
  [-0.9, -0.5, -0.5, -0.9],
  [0.9, 0.5, 0.5, 0.9],
  [-0.9, -0.76, -0.76, -0.9],
  [0.9, 0.76, 0.76, 0.9],
];

/** The square around the number of a home outside every area. */
export function SquareBadge({
  x,
  y,
  radius,
  freeLine,
  isHatched,
}: Readonly<Props>): ReactNode {
  const half = radius - SMALLER;
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const fill = useCopyFill();
  const thin = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const thick = Math.min(useCappedStroke("emphasis"), HEAVIEST, freeLine);
  const line = { profile: sketch.shape, stroke: color.highlight };
  return (
    <g>
      <SteadyRect
        x={x - half}
        y={y - half}
        {...{ ...line, fill, width: 2 * half, height: 2 * half }}
        strokeWidth={thick}
      />
      {isHatched ? (
        <g data-outside-hatch="">
          {HATCH.map(([x1, y1, x2, y2]) => {
            const shape = {
              kind: "line",
              x1: x + x1 * half,
              y1: y + y1 * half,
              x2: x + x2 * half,
              y2: y + y2 * half,
            } as const;
            return (
              <SteadyShape
                key={`${x1} ${y1}`}
                {...{ ...line, shape }}
                strokeWidth={thin}
              />
            );
          })}
        </g>
      ) : undefined}
    </g>
  );
}
