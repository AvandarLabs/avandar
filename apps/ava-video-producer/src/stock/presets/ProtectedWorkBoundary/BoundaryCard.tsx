import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "./boundaryLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  box: { x: number; y: number; width: number; height: number };
  text: string;
  /** The authored field of the text. */
  fieldPath: Array<string | number>;
  stroke: string;
  type: RoomyType;
  /** Names the outline for whoever reads the drawing. */
  mark: { [data: `data-${string}`]: string };
};

/** The corner of a card before the corner style scales it. */
const CARD_CORNER = 6;
/** The heaviest outline that stays inside a block. */
const HEAVIEST = 3;

/** A card with something to do on it: a commitment, or the new request. */
export function BoundaryCard({
  box,
  text,
  fieldPath,
  stroke,
  type: { fontSize, drop },
  mark,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  const ink = useCardInk("elevated");
  const { left, right, y, bottom, maxLines } = CARD.text;
  const radius = scales.corner(CARD_CORNER);
  const { x, y: top, width, height } = box;
  return (
    <>
      {/* A theme's cards may let through what is behind them. */}
      <rect {...box} rx={radius} fill={color.ground} />
      <SteadyRect
        {...mark}
        {...{ ...box, stroke, strokeWidth }}
        rx={radius}
        fill={color.elevated}
      />
      <LabelInRoom
        {...{ text, fontSize, maxLines }}
        x={x + left}
        y={top + y + drop}
        width={width - left - right}
        bottom={top + bottom}
        color={ink}
        fit={{
          slotId: fieldPath.join("."),
          fieldPath,
          container: {
            ...{ left: x, top, width, height, radius },
            stroke: strokeWidth / 2,
          },
        }}
      />
    </>
  );
}
