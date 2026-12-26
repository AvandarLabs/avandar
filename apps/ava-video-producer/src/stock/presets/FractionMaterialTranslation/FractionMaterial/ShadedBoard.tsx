import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import { getPartFill } from "../getPartFill";
import { getPartPlaces } from "../getPartPlaces";
import { BoardCell } from "./BoardCell";
import { PartLines } from "./PartLines";
import type { MaterialProps } from "./fractionMaterial.types";
import type { ReactNode } from "react";

const { width: whole, height } = FRACTION_PLACES.material;
/** The frame around the cells. */
const RIM = 5;
const FRAME = {
  x: -whole / 2 - RIM,
  y: -height / 2 - RIM,
  width: whole + 2 * RIM,
  height: height + 2 * RIM,
};

/** A framed board that gets a grid of equal cells and is shaded upward. */
export function ShadedBoard({
  accent,
  fraction: { denominator, numerator },
  id,
  state: { choice, divided },
}: Readonly<MaterialProps>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SteadyRect
        {...FRAME}
        rx={scales.corner(corner.cell)}
        fill={color.surface}
        stroke={useHolderLine()}
        strokeWidth={useCappedStroke("default")}
      />
      {getPartPlaces(denominator).map((part) => {
        return (
          <BoardCell
            key={part.left}
            {...{ accent, id, part }}
            fill={getPartFill({ choice, index: part.index, numerator })}
          />
        );
      })}
      <PartLines {...{ denominator, divided, id }} />
    </>
  );
}
