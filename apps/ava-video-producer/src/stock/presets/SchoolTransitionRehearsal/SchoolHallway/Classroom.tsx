import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DOORWAY, FLOOR_Y } from "../rehearsalLayout.constants";
import type { ReactNode } from "react";

type Props = { stopId: string; accent: string };

/** How wide the frame of the doorway is. */
const FRAME = 8;
/** The board on the far wall, over the head of whoever stands in the door. */
const BOARD = "M700 239 H760 V281 H700 Z M709 252 H751 M709 264 H738";

/** The classroom's open doorway, with the board that can be seen through it. */
export function Classroom({ stopId, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("default");
  const { left, right, top } = DOORWAY;
  const inner = `M${left + FRAME} ${FLOOR_Y} V${top + FRAME} H${right - FRAME} V${FLOOR_Y}`;
  return (
    <g data-classroom={stopId}>
      <SteadyShape
        shape={{ kind: "path", d: BOARD }}
        profile={sketch.shape}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left} ${FLOOR_Y} V${top} H${right} V${FLOOR_Y} ${inner}`,
        }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
