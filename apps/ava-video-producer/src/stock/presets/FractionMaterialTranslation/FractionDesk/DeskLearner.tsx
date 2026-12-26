import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import { getContactPoint } from "../getContactPoint";
import { getPartPlaces } from "../getPartPlaces";
import { LearnerArm } from "./LearnerArm";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../FractionMaterialTranslation.schema";
import type { FractionState } from "../useFractionState";
import type { ReactNode } from "react";

type Point = { x: number; y: number };

type Props = {
  accent: string;
  denominator: number;
  /** The middle of the material on the learner's desk. */
  desk: Point;
  id: string;
  index: number;
  material: Input["representations"][number]["material"];
  name: string;
  state: FractionState;
  type: RoomyType;
};

const { learner } = FRACTION_PLACES;
const { beside, size, over } = learner;
/** How far over the middle of the material the name starts and ends. */
const NAME = { over: 172, width: 220, bottomOver: 108 };

/** A learner under their name, with a hand on the first part. */
export function DeskLearner({
  accent,
  denominator,
  desk,
  id,
  index,
  material,
  name,
  state: { divided, reach },
  type,
}: Readonly<Props>): ReactNode {
  const x = desk.x + getPartPlaces(denominator)[0].center + beside;
  const shoulder = { x, y: desk.y - over };
  const contact = getContactPoint({ denominator, divided, material });
  return (
    <>
      <LowLabel
        {...{ type, x }}
        y={desk.y - NAME.over}
        bottom={desk.y - NAME.bottomOver}
        width={NAME.width}
        anchor="middle"
        text={name}
        fit={{
          slotId: `representations.${index}.learnerLabel`,
          fieldPath: ["representations", index, "learnerLabel"],
        }}
      />
      <g data-fraction-learner={id}>
        <PersonGlyph
          {...{ ...shoulder, size }}
          color={accent}
          omittedArms="left"
        />
        <g data-material-hand={id}>
          <LearnerArm {...{ accent, contact, desk, reach, shoulder }} />
        </g>
      </g>
    </>
  );
}
