import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import type { PartPlace } from "../getPartPlaces";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  /** How much of the cell is shaded, from 0 to 1. */
  fill: number;
  id: string;
  part: PartPlace;
};

const { height } = FRACTION_PLACES.material;
/** The shade keeps this far from the lines around its cell. */
const INSET = 3;

/** One cell of a board. The shade rises from its lower side. */
export function BoardCell({
  accent,
  fill,
  id,
  part: { left, width },
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const shade = (height - 2 * INSET) * fill;
  return (
    <>
      <rect
        data-piece-owner={id}
        data-selected={fill > 0}
        x={left}
        y={-height / 2}
        {...{ width, height }}
        fill={color.surface}
      />
      {fill > 0 ? (
        <rect
          data-part-fill={id}
          x={left + INSET}
          y={height / 2 - INSET - shade}
          width={width - 2 * INSET}
          height={shade}
          fill={accent}
        />
      ) : undefined}
    </>
  );
}
