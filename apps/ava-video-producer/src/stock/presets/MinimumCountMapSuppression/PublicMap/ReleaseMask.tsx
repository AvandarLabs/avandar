import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { getCardPlace } from "../getCardPlace";
import { CARD, GATE, LOCAL_PANEL } from "../suppressionPlaces.constants";
import type { ReactNode } from "react";

type Props = { id: string; index: number };

/** Free space between a line and what the mask lets through. */
const CLEAR = 0.5;

/**
 * Lets a count through in the lane under its row and inside its own public
 * card, and nowhere over the lines between them.
 */
export function ReleaseMask({ id, index }: Readonly<Props>): ReactNode {
  const margin = useCappedStroke("hairline") / 2 + CLEAR;
  const { x, y } = getCardPlace({ index, side: "public" });
  const laneTop = y + CARD.height + GATE.height / 2 + margin;
  const lane = { y: laneTop, height: y + CARD.rowStep - margin - laneTop };
  const panelRight = LOCAL_PANEL.x + LOCAL_PANEL.width;
  const windows = [
    { ...lane, x: CARD.localX, width: panelRight - margin - CARD.localX },
    {
      ...lane,
      x: panelRight + margin,
      width: x + CARD.width - panelRight - margin,
    },
    {
      x: x + margin,
      y: y + margin,
      width: CARD.width - 2 * margin,
      height: CARD.height - 2 * margin,
    },
  ];
  return (
    <clipPath id={id}>
      {windows.map((window) => {
        return <rect key={`${window.x} ${window.y}`} {...window} />;
      })}
    </clipPath>
  );
}
