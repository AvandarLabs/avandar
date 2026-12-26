import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the sign. */
  x: number;
  y: number;
  /** The upper edge of the bar it stands on. */
  bottom: number;
  /** 0 while the handle lies along its pipe, 1 when it lies across. */
  turned: number;
};

const RADIUS = 11;
/** Half of the handle, which stays inside the ring. */
const REACH = 7;
/** Room between the pipe and the outline of the bar. */
const BAR_ROOM = 9;
const QUARTER = 90;

/** A valve on a short pipe: a ring with a handle that turns in it. */
export function SignHandle({
  x,
  y,
  bottom,
  turned,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const outline = useCappedStroke("hairline");
  const handle = useCappedStroke("emphasis");
  const line = { profile: sketch.shape, stroke: color.highlight };
  return (
    <>
      <g data-outlet="distribution" data-closed={turned === 1}>
        <SteadyShape
          {...line}
          shape={{
            kind: "line",
            x1: x,
            y1: y + RADIUS,
            x2: x,
            y2: bottom - BAR_ROOM,
          }}
          strokeWidth={outline}
        />
        <SteadyShape
          {...line}
          shape={{ kind: "circle", cx: x, cy: y, r: RADIUS }}
          fill="none"
          strokeWidth={outline}
        />
      </g>
      <g
        data-term-turn="true"
        transform={`translate(${x} ${y}) rotate(${turned * QUARTER})`}
      >
        <SteadyShape
          {...line}
          shape={{ kind: "line", x1: 0, y1: -REACH, x2: 0, y2: REACH }}
          strokeWidth={handle}
        />
      </g>
    </>
  );
}
