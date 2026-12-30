import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REUNION_PLACES } from "../reunionPlaces.constants";
import { getNameWidthFromText, NAME_WIDTH } from "./getNameWidthFromText";
import type { Input } from "../VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

type Props = { input: Input; groupIndex: number; index: number; x: number };

const NAME_ROOM = {
  width: NAME_WIDTH,
  maxLines: 5,
  y: REUNION_PLACES.ground + 24,
  bottom: 550,
};

/** A person's name, which goes along under the ground. */
export function ReunionMemberCaption({
  input,
  groupIndex,
  index,
  x,
}: Readonly<Props>): ReactNode {
  const rooms = input.groups.flatMap(({ members }) => {
    return members.map(({ label }) => {
      return { ...NAME_ROOM, text: label };
    });
  });
  const { fontSize, drop } = useRoomyType({ step: "3xs", rooms });
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const text = input.groups[groupIndex].members[index].label;
  return (
    <LabelInRoom
      {...NAME_ROOM}
      text={text}
      width={getNameWidthFromText({ text, role, fontSize })}
      x={x}
      anchor="middle"
      y={NAME_ROOM.y + drop}
      fontSize={fontSize}
      fit={{
        slotId: `groups.${groupIndex}.members.${index}.label`,
        fieldPath: ["groups", groupIndex, "members", index, "label"],
      }}
    />
  );
}
