import { Motion } from "../../../motion";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { NOTE_HEIGHT } from "./getFeedbackNoteFromSchedule";
import type { FeedbackNotePose } from "./getFeedbackNoteFromSchedule";
import type { ReactNode } from "react";

type Props = { index: number; note: FeedbackNotePose; radius: number };

/** The note's own sheet, which steps back once it is in the trail. */
export function NoteSheet({
  index,
  note: { x, y, width, archived },
  radius,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { opacity } = GraphicThemeHooks.useGraphicTheme().atomic;
  return (
    <SteadyRect
      data-feedback-round={index}
      x={x}
      y={y}
      width={width}
      height={NOTE_HEIGHT}
      rx={radius}
      fill={color.elevated}
      stroke={color.highlight}
      strokeOpacity={Motion.mix({ t: archived, from: 1, to: opacity["40"] })}
    />
  );
}
