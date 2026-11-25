import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPeerContributionRecognitionTextSlots } from "./getPeerContributionRecognitionTextSlots/getPeerContributionRecognitionTextSlots";
import { RecognitionExchange } from "./RecognitionExchange/RecognitionExchange";
import { RecognitionObjects } from "./RecognitionObjects/RecognitionObjects";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};
/** Frames the people's names take to fade in. */
const NAMES_FRAMES = 14;
const EXAMPLE_IDS = ["exampleLabel"] as const;
const PEOPLE_IDS = ["people.contributor", "people.colleague"] as const;

/** Specific appreciation retains the contributor's objects and authorship. */
export function PeerContributionRecognition({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getPeerContributionRecognitionTextSlots({ input, theme });
  const focusedIndex = input.contributions.findIndex(
    propEq("id", input.focusedContributionId),
  );
  const focusedX =
    input.contributions.length === 1 ? 400 : 300 + focusedIndex * 220;
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels slots={slots} ids={EXAMPLE_IDS} />
        <RecognitionExchange
          input={input}
          frame={frame}
          accent={accent}
          focusedX={focusedX}
        />
        <RecognitionObjects input={input} frame={frame} accent={accent} />
        <g
          opacity={Motion.ramp({
            frame,
            at: 12,
            dur: motion.scale(NAMES_FRAMES),
            easing: motion.reveal.easing,
          })}
        >
          <CheckedLabels slots={slots} ids={PEOPLE_IDS} />
        </g>
      </g>
    </StockTextSlotsContext.Provider>
  );
}
