import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RETURN_PLACES } from "../returnPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  name: string;
  type: RoomyType;
  x: number;
  y: number;
};

const { size } = RETURN_PLACES.learner;
/** The name over the learner. It ends well before the first sheet's number. */
const NAME = { left: 66, width: 90, top: 80, bottom: 36 };
/** The learner's right arm, from the shoulder to the edge of a sheet. */
const ARM = "M0 0 L25 -10 L35 -10";

/** The learner under their name, with a hand on the first sheet. */
export function CarryingLearner({
  accent,
  name,
  type,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <g data-learner="true" transform={`translate(${x} ${y})`}>
        <PersonGlyph
          x={0}
          y={0}
          {...{ size }}
          color={accent}
          omittedArms="right"
        />
        <SteadyShape
          shape={{ kind: "path", d: ARM }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={useCappedStroke("emphasis")}
        />
      </g>
      <LowLabel
        {...{ type }}
        x={x - NAME.left}
        y={y - NAME.top}
        width={NAME.width}
        bottom={y - NAME.bottom}
        text={name}
        fit={{ slotId: "people.learner", fieldPath: ["people", "learner"] }}
      />
    </>
  );
}
