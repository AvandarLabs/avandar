import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_CUES } from "../fractionCues.constants";
import { getPartPlaces } from "../getPartPlaces";
import type { Input } from "../FractionMaterialTranslation.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  fraction: Input["fraction"];
  id: string;
};

/** The marks stand between the material and the desk. */
const MARK = { top: 34, bottom: 46 };

/** A short mark under the middle of each chosen part. */
export function PartMarks({
  frame,
  accent,
  fraction: { denominator, numerator },
  id,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const { mark, settled } = FRACTION_CUES;
  return (
    <CueFadeIn {...{ frame }} cue={mark} last={settled} step="reveal">
      {getPartPlaces(denominator)
        .slice(0, numerator)
        .map(({ center }) => {
          return (
            <g key={center} data-part-mark={id}>
              <SteadyShape
                shape={{
                  kind: "path",
                  d: `M${center} ${MARK.top} V${MARK.bottom}`,
                }}
                profile={sketch.shape}
                stroke={accent}
                {...{ strokeWidth }}
              />
            </g>
          );
        })}
    </CueFadeIn>
  );
}
