import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RECOGNITION_CUES } from "../getRecognitionSchedule";
import { useWordsBaseline, WORDS } from "./useWordsBaseline";
import { useWordsBox } from "./useWordsBox";
import { WordsShape } from "./WordsShape";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "acknowledgment"> & { frame: number; color: string };

/** What the colleague says or writes, in the author's words. */
export function Acknowledgment({
  acknowledgment: { text, form },
  frame,
  color,
}: Readonly<Props>): ReactNode {
  const { roughness } = GraphicThemeHooks.useGraphicTokens().sketch.box;
  const box = useWordsBox(form);
  const ink = useCardInk("surface");
  const y = useWordsBaseline(text);
  return (
    <CueFadeIn frame={frame} {...RECOGNITION_CUES.words}>
      <WordsShape {...{ form, box, color }} />
      <LabelInRoom
        {...WORDS}
        text={text}
        y={y}
        color={ink}
        fit={{
          slotId: "acknowledgment.text",
          fieldPath: ["acknowledgment", "text"],
          container: { ...box, stroke: box.stroke / 2 },
          unsupportedGeometry: roughness ? "rough-box" : undefined,
        }}
      />
    </CueFadeIn>
  );
}
