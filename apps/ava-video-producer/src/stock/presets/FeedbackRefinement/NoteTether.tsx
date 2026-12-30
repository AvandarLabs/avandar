import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FeedbackNotePose } from "./getFeedbackNoteFromSchedule";
import type { ReactNode } from "react";

type Props = { index: number; note: FeedbackNotePose };

/** The bottom of the card the note hangs from. */
const CARD_BOTTOM = 320;

/** The short line that holds a note to its card. */
export function NoteTether({
  index,
  note: { x, y, width },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-feedback-tether={index}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${x + width / 2} ${CARD_BOTTOM} V${y}`,
        }}
        profile={sketch.shape}
        stroke={color.highlight}
      />
    </g>
  );
}
