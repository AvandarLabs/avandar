import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  index: number;
  /** The middle of the learner's lane. */
  lane: number;
  /** The difference with its unit. */
  text: string;
  type: RoomyType;
};

const { value } = EXPERIMENT_PLACES.row;
/** From the middle of the lane. */
const LINE = { y: 20, bottom: 41, arrow: 16 };
/** The arrow stands left of the column. */
const ARROW = { left: value.x - 15, right: value.x - 3, head: 3 };

/** How far the ball stopped from one prediction. */
export function PredictionDifference({
  index,
  lane,
  text,
  type: { drop, fontSize },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { left, right, head } = ARROW;
  const y = lane + LINE.arrow;
  const d = [
    `M${left} ${y} H${right}`,
    `M${left + head} ${y - head} L${left} ${y} L${left + head} ${y + head}`,
    `M${right - head} ${y - head} L${right} ${y} L${right - head} ${y + head}`,
  ].join(" ");
  return (
    <g data-prediction-difference={index} aria-label={`↔ ${text}`}>
      <SteadyShape
        shape={{ kind: "path", d }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={useCappedStroke("hairline")}
      />
      <LabelInRoom
        {...value}
        text={text}
        y={lane + LINE.y + drop}
        fontSize={fontSize}
        maxLines={2}
        bottom={lane + LINE.bottom}
        fit={{
          slotId: `learners.${index}.difference`,
          fieldPath: ["observationDistance"],
        }}
      />
    </g>
  );
}
