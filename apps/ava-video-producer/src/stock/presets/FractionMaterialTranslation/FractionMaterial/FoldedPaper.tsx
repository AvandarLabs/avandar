import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getFoldDepth } from "../getFoldDepth";
import { getPartFill } from "../getPartFill";
import { getPartPlaces } from "../getPartPlaces";
import { getPaperPath } from "./getPaperPath";
import { PaperPart } from "./PaperPart";
import { PartLines } from "./PartLines";
import type { MaterialProps } from "./fractionMaterial.types";
import type { ReactNode } from "react";

/** A paper strip that is creased into equal parts and colored in. */
export function FoldedPaper({
  accent,
  fraction: { denominator, numerator },
  id,
  state: { choice, divided },
}: Readonly<MaterialProps>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const paper = { denominator, divided };
  return (
    <>
      {getPartPlaces(denominator).map((part) => {
        return (
          <PaperPart
            key={part.left}
            {...{ ...paper, accent, id, part }}
            fill={getPartFill({ choice, index: part.index, numerator })}
          />
        );
      })}
      <PartLines
        {...{ ...paper, id }}
        getDepth={(index) => {
          return getFoldDepth({ divided, index });
        }}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: getPaperPath({ ...paper, from: 0, to: denominator }),
        }}
        profile={sketch.shape}
        stroke={useHolderLine()}
        strokeWidth={useCappedStroke("hairline")}
      />
    </>
  );
}
