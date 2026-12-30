import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ONE_LINE } from "../suppressionPlaces.constants";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the sign. */
  x: number;
  y: number;
  color: string;
  strokeWidth: number;
  fit: TextFitHint;
};

const RADIUS = 11;
/** The room of the figure inside the ring, around its middle. */
const FIGURE = { text: "0", width: 14, maxLines: ONE_LINE, y: 5, bottom: 7 };

/** A 0 in a ring: a count of nothing, which is reported. */
export function ZeroSign({
  x,
  y,
  color,
  strokeWidth,
  fit,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { fontSize, drop } = useRoomyType({ step: "xs", rooms: [FIGURE] });
  return (
    <g>
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: RADIUS }}
        profile={sketch.shape}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <LabelInRoom
        {...{ ...FIGURE, x, fontSize, fit }}
        y={y + FIGURE.y + drop}
        bottom={y + FIGURE.bottom}
        anchor="middle"
      />
    </g>
  );
}
