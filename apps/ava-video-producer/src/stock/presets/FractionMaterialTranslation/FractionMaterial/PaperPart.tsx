import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import { getPaperPath } from "./getPaperPath";
import type { PartPlace } from "../getPartPlaces";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  denominator: number;
  divided: number;
  /** How much of the part is colored in, from 0 to 1. */
  fill: number;
  id: string;
  part: PartPlace;
};

const { height } = FRACTION_PLACES.material;
/** The color keeps this far from the lines around its part. */
const INSET = 3;

/** One part of a paper strip. The color runs in from its left side. */
export function PaperPart({
  accent,
  denominator,
  divided,
  fill,
  id,
  part: { index, left, width },
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const [from, to] = [index, index + 1];
  return (
    <>
      <path
        data-piece-owner={id}
        data-selected={fill > 0}
        d={getPaperPath({ from, to, denominator, divided })}
        fill={color.surface}
      />
      {fill > 0 ? (
        <rect
          data-part-fill={id}
          x={left + INSET}
          y={INSET - height / 2}
          width={(width - 2 * INSET) * fill}
          height={height - 2 * INSET}
          fill={accent}
        />
      ) : undefined}
    </>
  );
}
