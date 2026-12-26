import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BACKFILL_CUES } from "../backfillCues.constants";
import { CARD } from "../backfillPlaces.constants";
import type { ReactNode } from "react";

type Props = { frame: number; accent: string };

/** The accent is as long as the words and the total of a card take. */
const LENGTH = CARD.width - 2 * CARD.padding;

/**
 * The accent at the bottom of the snapshot that is being read. It leaves the
 * earlier card at its right end while it comes into the revised one at its
 * left end, so it is never seen between the two.
 */
export function ReportingTab({ frame, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("emphasis");
  const moved =
    LENGTH *
    getCueProgress({
      frame,
      cue: BACKFILL_CUES.accent,
      frames: motion.hero,
      last: BACKFILL_CUES.accentStands,
      easing: motion.entrance.easing,
    });
  const y = CARD.bottom - CARD.accentRise;
  const [earlierX, revisedX] = [CARD.x.earlier, CARD.x.revised].map((x) => {
    return x + CARD.padding;
  });
  const parts = [
    { x: earlierX + moved, length: LENGTH - moved },
    { x: revisedX, length: moved },
  ].filter(({ length }) => {
    return length > 0;
  });
  return (
    <g data-reporting-tab="">
      <SteadyShape
        shape={{
          kind: "path",
          d: parts
            .map(({ x, length }) => {
              return `M${x} ${y}h${length}`;
            })
            .join(""),
        }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
