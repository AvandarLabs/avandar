import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
const PEOPLE_FITS = [
  { slotId: "people.contributor", fieldPath: ["people", "contributor"] },
  { slotId: "people.colleague", fieldPath: ["people", "colleague"] },
];

/** Specific appreciation retains the contributor's objects and authorship. */
export function PeerContributionRecognition({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const focusedIndex = input.contributions.findIndex(
    propEq("id", input.focusedContributionId),
  );
  const focusedX =
    input.contributions.length === 1 ? 400 : 300 + focusedIndex * 220;
  return (
    <g>
      <LabelSlots
        fits={[{ slotId: "exampleLabel", fieldPath: ["exampleLabel"] }]}
        labels={[[input.exampleLabel, 60, 560, 840, 14, 2]]}
      />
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
        <LabelSlots
          fits={PEOPLE_FITS}
          labels={[
            [input.people.contributor, 60, 420, 200, 20, 4],
            [input.people.colleague, 720, 420, 180, 20, 4],
          ]}
        />
      </g>
    </g>
  );
}
