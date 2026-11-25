import { Motion } from "../../../motion";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DuplicateGroup } from "./DuplicateGroup";
import { getDuplicateReviewTextSlots } from "./getDuplicateReviewTextSlots/getDuplicateReviewTextSlots";
import { ReviewHeadings } from "./ReviewHeadings";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DuplicateReviewStack.schema";
import type { ReactNode } from "react";
/** Frame, theme and complete validated authored input. */
export type Props = GraphicProps & {
  input: Input;
};
/** Frames the whole review takes to fade in. */
const INTRO_FRAMES = 20;
/** Candidate records align by comparison data before explicit retention. */
export function DuplicateReviewStack({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getDuplicateReviewTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g
        opacity={Motion.ramp({
          frame,
          at: 12,
          dur: motion.scale(INTRO_FRAMES),
          easing: motion.reveal.easing,
        })}
      >
        <ReviewHeadings input={input} />
        {input.groups.map((group, groupIndex) => {
          return (
            <DuplicateGroup
              key={group.id}
              frame={frame}
              input={input}
              group={group}
              groupIndex={groupIndex}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
