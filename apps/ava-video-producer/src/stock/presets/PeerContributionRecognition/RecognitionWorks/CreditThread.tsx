import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RECOGNITION_CUES } from "../getRecognitionSchedule";
import {
  CREDIT_END,
  getChosenIndex,
  getContactPoint,
} from "../recognitionLayout.constants";
import { useCardCorner } from "../useCardCorner";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The dashed line from the chosen work to whoever made it. */
export function CreditThread({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const getCorner = useCardCorner();
  const strokeWidth = useCappedStroke("default");
  const index = getChosenIndex(input);
  const start = getContactPoint({
    index,
    numWorks: input.contributions.length,
    corner: getCorner(input.contributions[index].artifact),
    side: "left",
  });
  return (
    <CueFadeIn
      data-credit=""
      data-credit-thread=""
      data-acknowledgment-anchor="true"
      frame={frame}
      {...RECOGNITION_CUES.credit}
    >
      <SteadyShape
        shape={{
          kind: "line",
          x1: start.x,
          y1: start.y,
          x2: CREDIT_END.x,
          y2: CREDIT_END.y,
        }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={strokeWidth}
        strokeDasharray={atomic.dash.spaced.join(" ")}
      />
    </CueFadeIn>
  );
}
