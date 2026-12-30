import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import { getEndLabelWidth } from "./getEndLabelWidth";
import type { Input } from "../SharedExperimentPredictions.schema";
import type { ExperimentType } from "../useExperimentType";
import type { ReactNode } from "react";

type Props = { input: Input; type: ExperimentType };

const { ruler } = EXPERIMENT_PLACES;
/** Both ends of the ruler keep clear of the ball and of a stop below them. */
const ZERO = { x: ruler.x - 11, y: ruler.y + 16, width: 18 };
const MAXIMUM = {
  x: ruler.x + ruler.width + 9,
  y: ruler.y + 4,
  room: 70,
  bottom: ruler.y + 76,
};
const ORIGIN = { x: ZERO.x - 22, width: 376, bottom: ruler.y + 46 };

/** The two ends of the ruler, and what it measures from. */
export function RulerLabels({
  input: { labels, track },
  type: { name, value },
}: Readonly<Props>): ReactNode {
  const { data: role } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const maximum = `${track.maximum} ${track.unit}`;
  return (
    <g data-track-labels="true">
      <LabelInRoom
        {...ORIGIN}
        y={ZERO.y + name.drop}
        anchor="end"
        text={labels.origin}
        fontSize={name.fontSize}
        maxLines={3}
        fit={{ slotId: "labels.origin", fieldPath: ["labels", "origin"] }}
      />
      <LabelInRoom
        {...ZERO}
        y={ZERO.y + value.drop}
        anchor="end"
        text="0"
        fontSize={value.fontSize}
        maxLines={1}
        bottom={ORIGIN.bottom}
        fit={{ slotId: "track.zero", fieldPath: ["track"] }}
      />
      <LabelInRoom
        x={MAXIMUM.x}
        y={MAXIMUM.y + value.drop}
        width={getEndLabelWidth({
          text: maximum,
          fontSize: value.fontSize,
          role,
          room: MAXIMUM.room,
        })}
        text={maximum}
        fontSize={value.fontSize}
        maxLines={5}
        bottom={MAXIMUM.bottom}
        fit={{ slotId: "track.maximum", fieldPath: ["track", "maximum"] }}
      />
    </g>
  );
}
