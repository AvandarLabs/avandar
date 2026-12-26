import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { UNDERLINE } from "../draftSchedule";
import { useDrawnShare } from "../useDrawnShare";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { ReactNode } from "react";

/** How far the line is under the words. */
const OFFSET_Y = 8;
/** What stays free before the next line, so that every phrase has its own. */
const GAP = 4;

/** The line under a phrase that becomes a card. */
export function PhraseUnderline({
  frame,
  part: { id, x, y, width },
  accent,
}: Readonly<{
  frame: number;
  part: PlacedPhrasePart;
  accent: string;
}>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const share = useDrawnShare({ frame, drawing: UNDERLINE });
  if (frame < UNDERLINE.cue) {
    return null;
  }
  const drawn = Math.max(width - GAP, width / 2) * share;
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M${x} ${y + OFFSET_Y} h${drawn}` }}
      profile={sketch.shape}
      data-phrase-underline={id}
      stroke={accent}
      strokeWidth={strokeWidth}
    />
  );
}
