import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ReactNode } from "react";

type Props = {
  input: Pick<Input, "people" | "showJobRoles">;
  index: number;
  /** The middle of the seat. */
  x: number;
};

/** A name grows upward from its last line, so it stays by its own job. */
const NAME = {
  y: 74,
  bottom: 178,
  width: 220,
  maxLines: 3,
  anchor: "middle",
} as const;

const LAST_NAME_BASELINE = 171;

/** The first baseline that puts a name's last line in its own place. */
function useNameBaseline({
  text,
  fontSize,
}: Readonly<{
  text: string;
  fontSize: ReturnType<typeof useRoomyType>["fontSize"];
}>): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = getRoomyLabelLayout({
    text,
    width: NAME.width,
    maxLines: NAME.maxLines,
    role,
    fontSize,
  });
  return layout
    ? Math.max(NAME.y, LAST_NAME_BASELINE - getLastBaselineRise(layout))
    : NAME.y;
}

/** The name in its fixed place, at one size for both people. */
export function PersonName({
  people,
  index,
  x,
}: Readonly<Omit<Props, "input"> & Pick<Input, "people">>): ReactNode {
  const { fontSize } = useRoomyType({
    step: "2xl",
    rooms: people.map(({ label }) => {
      return { ...NAME, text: label };
    }),
  });
  const { label } = people[index];
  const y = useNameBaseline({ text: label, fontSize });
  return (
    <RoomyLabel
      {...NAME}
      text={label}
      x={x}
      y={y}
      type={{ fontSize, drop: 0 }}
      fit={{
        slotId: `people.${index}.label`,
        fieldPath: ["people", index, "label"],
      }}
    />
  );
}
