import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SHOULDERS } from "../recognitionLayout.constants";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

/** Right under the feet, down to the line that names the example. */
const NAME = {
  y: 478,
  bottom: 544,
  width: 200,
  maxLines: 4,
  anchor: "middle",
} as const;

const FIELDS = { maker: "contributor", colleague: "colleague" } as const;

type Props = Pick<Input, "people"> & {
  who: keyof typeof SHOULDERS;
  color?: string;
};

/** A name centered under its own person, at one size for both. */
export function PersonName({ people, who, color }: Readonly<Props>): ReactNode {
  const { fontSize, drop } = useRoomyType({
    step: "2xl",
    rooms: [people.contributor, people.colleague].map((text) => {
      return { ...NAME, text };
    }),
  });
  const field = FIELDS[who];
  return (
    <LabelInRoom
      {...NAME}
      text={people[field]}
      x={SHOULDERS[who].x}
      y={NAME.y + drop}
      fontSize={fontSize}
      color={color}
      fit={{ slotId: `people.${field}`, fieldPath: ["people", field] }}
    />
  );
}
