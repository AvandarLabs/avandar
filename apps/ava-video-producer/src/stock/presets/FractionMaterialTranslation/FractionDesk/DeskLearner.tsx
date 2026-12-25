import { Motion } from "../../../../motion";
import { getArmPathFromShoulder } from "../../../primitives/PersonGlyph/getArmPathFromShoulder";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import { getContactPoint } from "../getContactPoint";
import { getPartPlaces } from "../getPartPlaces";
import { LowLabel } from "../LowLabel";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../FractionMaterialTranslation.schema";
import type { FractionState } from "../useFractionState";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  denominator: number;
  /** The middle of the learner's own desk. */
  deskX: number;
  id: string;
  index: number;
  material: Input["representations"][number]["material"];
  name: string;
  state: FractionState;
  type: RoomyType;
};

const { desks, learner } = FRACTION_PLACES;
const { beside, size, y } = learner;
const NAME = { y: 158, width: 220, bottom: 222 };
/** Where the left hand hangs, from the shoulder. */
const REST = { x: -16, y: 10 };

/** A learner under their name, with a hand on the first part. */
export function DeskLearner({
  accent,
  denominator,
  deskX,
  id,
  index,
  material,
  name,
  state: { divided, reach },
  type,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const x = deskX + getPartPlaces(denominator)[0].center + beside;
  const contact = getContactPoint({ denominator, divided, material });
  const hand = {
    x: Motion.mix({ t: reach, from: x + REST.x, to: deskX + contact.x }),
    y: Motion.mix({ t: reach, from: y + REST.y, to: desks.y + contact.y }),
  };
  const arm = { shoulder: { x, y }, hand, size, side: "left" } as const;
  return (
    <>
      <LowLabel
        {...{ ...NAME, type, x }}
        anchor="middle"
        text={name}
        fit={{
          slotId: `representations.${index}.learnerLabel`,
          fieldPath: ["representations", index, "learnerLabel"],
        }}
      />
      <g data-fraction-learner={id}>
        <PersonGlyph {...{ x, y, size }} color={accent} omittedArms="left" />
        <g data-material-hand={id}>
          <SteadyShape
            shape={{ kind: "path", d: getArmPathFromShoulder(arm) }}
            profile={sketch.shape}
            stroke={accent}
            strokeWidth={useCappedStroke("emphasis")}
          />
        </g>
      </g>
    </>
  );
}
