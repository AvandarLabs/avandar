import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { getReplacedArm } from "../../../primitives/PersonGlyph/getReplacedArm/getReplacedArm";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { RequestArm } from "./RequestArm";
import type { getBookingFromFrame } from "../getBookingFromFrame";
import type { Input } from "../SharedWorkshopBooking.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  scene: ReturnType<typeof getBookingFromFrame>;
  frame: number;
  index: number;
  accent: string;
};

type Props = {
  scene: Readonly<ParentProps>["scene"];
  index: Readonly<ParentProps>["index"];
  accent: Readonly<ParentProps>["accent"];
  request: Readonly<ParentProps>["input"]["requests"][number];
  personX: number;
  personY: number;
  handX: number;
  handY: number;
};

/** The size the person is drawn at. */
const SIZE = 48;

/**
 * The resting arm to leave out. `RequestArm` hangs down the torso and shows
 * only between the legs, until the person reaches for the machine.
 */
function _getOmittedArm({
  personX,
  personY,
  handX,
  handY,
}: Readonly<Props>): ReturnType<typeof getReplacedArm> {
  return getReplacedArm({
    joints: [
      { x: personX, y: personY },
      { x: handX, y: handY },
    ],
    size: SIZE,
    side: "right",
  });
}

/** Renders the booking person and use marker in authored paint order. */
export function BookingPersonAndUseMarker(options: Readonly<Props>): ReactNode {
  const { personX, personY } = options;
  return (
    <>
      <PersonGlyph
        x={personX}
        y={personY}
        size={SIZE}
        color={options.accent}
        posture={options.scene.use === 1 ? "seated" : "standing"}
        omittedArms={_getOmittedArm(options)}
      />
      <LabelSlots
        fits={[
          {
            slotId: `requests.${options.index}.personNumber`,
            fieldPath: ["requests", options.index],
          },
        ]}
        labels={[
          [String(options.index + 1), personX - 28, personY - 18, 20, 12, 1],
        ]}
      />
      <RequestArm
        requestId={options.request.id}
        person={{ x: personX, y: personY }}
        hand={{ x: options.handX, y: options.handY }}
        accent={options.accent}
      />
      {options.scene.use === 1 ? (
        <circle
          data-use-person={options.request.id}
          cx={options.handX}
          cy={options.handY}
          r={4}
          fill={options.accent}
        />
      ) : undefined}
    </>
  );
}
