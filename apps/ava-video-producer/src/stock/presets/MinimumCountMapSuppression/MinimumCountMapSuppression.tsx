import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LocalSheet } from "./LocalSheet/LocalSheet";
import { makePublicCellsFromInput } from "./makePublicCellsFromInput";
import { PublicMap } from "./PublicMap/PublicMap";
import { SignKey } from "./SignKey";
import { SUPPRESSION_CUES } from "./suppressionCues.constants";
import { SuppressionHeadings } from "./SuppressionHeadings";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A small count is held back at its source. The public side gets cleaned
 * cells only, so it cannot show or hint at a count that was held back.
 */
export function MinimumCountMapSuppression({
  input,
  frame,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { copy, labels } = input;
  const opening = getCueProgress({
    frame,
    cue: 0,
    frames: reveal.duration,
    last: SUPPRESSION_CUES.local,
    easing: reveal.easing,
  });
  return (
    <g opacity={opening}>
      <SuppressionHeadings copy={copy} labels={labels} />
      <CueFadeIn
        frame={frame}
        cue={SUPPRESSION_CUES.local}
        last={SUPPRESSION_CUES.localStands}
        step="reveal"
      >
        <LocalSheet input={input} frame={frame} />
        <SignKey labels={labels} />
      </CueFadeIn>
      <PublicMap
        {...{ labels, frame, accent, id }}
        cells={makePublicCellsFromInput(input)}
      />
    </g>
  );
}
