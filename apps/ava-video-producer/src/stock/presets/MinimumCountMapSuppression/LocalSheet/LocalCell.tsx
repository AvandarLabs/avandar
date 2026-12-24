import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CellName } from "../CellName";
import { getCardPlace } from "../getCardPlace";
import { CARD } from "../suppressionPlaces.constants";
import { CellGate } from "./CellGate";
import { LocalCount } from "./LocalCount";
import { useGateShut } from "./useGateShut";
import type { Input } from "../MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number };

/** One cell with its own count, and the gate that count has to pass. */
export function LocalCell({
  input: { cells, minimum, showLocalCounts },
  index,
  frame,
}: Readonly<Props>): ReactNode {
  const { id, label, count } = cells[index];
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const place = getCardPlace({ index, side: "local" });
  const { x, y, middle } = place;
  const isHeldBack = count !== null && count > 0 && count < minimum;
  const numCells = cells.length;
  const shut = useGateShut({ frame, index, numCells, isHeldBack });
  return (
    <g>
      <SteadyRect
        {...{ x, y, strokeWidth }}
        width={CARD.width}
        height={CARD.height}
        rx={shapes.corner(corner.cell)}
        fill={color.surface}
        stroke={color.line}
      />
      <CellName
        {...{ index, place }}
        name={label}
        side="local"
        card="surface"
      />
      {showLocalCounts ? (
        <LocalCount {...{ count, index, place }} />
      ) : undefined}
      <CellGate
        {...{ index, shut }}
        x={middle}
        y={y + CARD.height}
        cellId={id}
      />
    </g>
  );
}
