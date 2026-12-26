import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import { getPartPlaces } from "../getPartPlaces";
import type { ReactNode } from "react";

type Props = {
  denominator: number;
  /** How much of each line is drawn, from its upper end. */
  divided: number;
  id: string;
  /** How deep a line hangs, by the number of the part to its right. */
  getDepth?: (index: number) => number;
};

const { height } = FRACTION_PLACES.material;

/** The lines between the equal parts of a paper strip or a board. */
export function PartLines({
  denominator,
  divided,
  id,
  getDepth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const stroke = useHolderLine();
  const strokeWidth = useCappedStroke("hairline");
  if (divided === 0) {
    return null;
  }
  return getPartPlaces(denominator)
    .slice(1)
    .map(({ index, left }) => {
      const top = (getDepth?.(index) ?? 0) - height / 2;
      return (
        <g key={left} data-part-line={id}>
          <SteadyShape
            shape={{
              kind: "path",
              d: `M${left} ${top} V${top + height * divided}`,
            }}
            profile={sketch.shape}
            {...{ stroke, strokeWidth }}
          />
        </g>
      );
    });
}
