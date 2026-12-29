import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ANSWER_CELL } from "./getMapPointFromPosition";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  /** The district's place in the list, from 0. */
  district: number;
  x: number;
  y: number;
  color: string;
  fit: TextFitHint;
};

/**
 * A district's number on its own color. It belongs on a cell of the color that
 * the map has, so that the two look alike.
 */
export function DistrictSwatch({
  district,
  x,
  y,
  color,
  fit,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const { width, height } = ANSWER_CELL;
  const room = {
    text: String(district + 1),
    width: 20,
    maxLines: 1,
    y: y + 16,
    bottom: y + 20,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  return (
    <g>
      <SteadyRect
        {...{ x, y, width, height }}
        fill={color}
        fillOpacity={wash(tokens.alpha.wash)}
        stroke={tokens.color.inactive}
      />
      <RoomyLabel {...room} {...{ type, fit }} x={x + 14} card="surface" />
    </g>
  );
}
