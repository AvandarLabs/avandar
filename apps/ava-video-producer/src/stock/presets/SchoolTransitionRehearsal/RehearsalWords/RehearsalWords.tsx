import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { PLACE_MIDDLES } from "../rehearsalLayout.constants";
import { ChoiceLabel } from "./ChoiceLabel";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../SchoolTransitionRehearsal.schema";
import type { RehearsalScene } from "../useRehearsalScene";
import type { ReactNode } from "react";

type Props = Pick<RehearsalScene, "isChoiceResolved"> & {
  input: Input;
  accent: string;
};

type Caption = LabelRoom & {
  x: number;
  fieldPath: Array<string | number>;
};

const EXAMPLE = { x: 48, y: 38, width: 864, maxLines: 2, bottom: 62 };
const SETTING = { x: 48, y: 78, width: 410, maxLines: 3, bottom: 120 };
const PRACTICE = { x: 505, y: 78, width: 407, maxLines: 3, bottom: 108 };
const CHOICE = { x: 519, y: 126, width: 393, maxLines: 3, bottom: 155 };
/** Over the locker and over the doorway. */
const PLACE = { y: 176, width: 320, maxLines: 3, bottom: 208 };

/** What is shown, and the two places by their names. */
function _getCaptions({ labels, stops }: Input): Caption[] {
  return [
    {
      ...SETTING,
      text: labels.setting,
      fieldPath: ["labels", "setting"],
    },
    {
      ...PRACTICE,
      text: labels.practice,
      fieldPath: ["labels", "practice"],
    },
    ...stops.map(({ label }, index) => {
      return {
        ...PLACE,
        x: PLACE_MIDDLES[index],
        anchor: "middle",
        text: label,
        fieldPath: ["stops", index, "label"],
      };
    }),
  ];
}

/** Every label but the steps and the names of the people. */
export function RehearsalWords({
  input,
  isChoiceResolved,
  accent,
}: Readonly<Props>): ReactNode {
  const { example, choice } = input.labels;
  const heading: Caption = {
    ...EXAMPLE,
    text: example,
    fieldPath: ["labels", "example"],
  };
  const choiceRoom = { ...CHOICE, text: choice };
  const captions = _getCaptions(input);
  const headingType = useRoomyType({ step: "xl", rooms: [heading] });
  const type = useRoomyType({ step: "md", rooms: [...captions, choiceRoom] });
  return (
    <g>
      {[
        { ...heading, type: headingType },
        ...captions.map((caption) => {
          return { ...caption, type };
        }),
      ].map(({ fieldPath, ...caption }) => {
        const slotId = fieldPath.join(".");
        return (
          <RoomyLabel key={slotId} {...caption} fit={{ slotId, fieldPath }} />
        );
      })}
      <ChoiceLabel
        room={choiceRoom}
        isResolved={isChoiceResolved}
        {...{ type, accent }}
      />
    </g>
  );
}
