import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { CAPTION_ROOM } from "./feedbackCaption.constants";
import type { ReactNode } from "react";

type Props = {
  text: string;
  opacity: number;
  /** The left edge of the card it belongs to. */
  cardX: number;
  accent: string;
};

/** How the caption is set. */
const TYPE = { fontSize: 20, maxLines: 3 } as const;

/** The closing outcome under the card, once the exchange is over. */
export function FinalArtifactCaption({
  text,
  opacity,
  cardX,
  accent,
}: Readonly<Props>): ReactNode {
  if (opacity === 0) {
    return undefined;
  }
  const { width, y, bottom } = CAPTION_ROOM;
  return (
    <g data-final-caption={text} opacity={opacity}>
      <LabelInRoom
        fit={{ slotId: "finalLabel", fieldPath: ["finalLabel"] }}
        text={text}
        x={cardX + width / 2}
        y={y}
        bottom={bottom}
        width={width}
        {...TYPE}
        anchor="middle"
        color={accent}
      />
    </g>
  );
}
