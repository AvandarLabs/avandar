import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";

/** Under the table, below each person. */
const ROLE = {
  y: 401,
  bottom: 436,
  width: 220,
  maxLines: 4,
  anchor: "middle",
} as const;

type Props = Pick<ExchangeScene, "seats"> &
  Pick<Input, "labels"> & { expertIndex: number };

/** What each person does with the topic. */
export function RoleLabels({
  seats,
  labels,
  expertIndex,
}: Readonly<Props>): ReactNode {
  const type = useRoomyType({
    step: "xs",
    rooms: [labels.demonstrates, labels.learns].map((text) => {
      return { ...ROLE, text };
    }),
  });
  return seats.map(({ x }, index) => {
    const role = expertIndex === index ? "demonstrates" : "learns";
    return (
      <RoomyLabel
        key={x}
        {...ROLE}
        text={labels[role]}
        x={x}
        type={type}
        fit={{
          slotId: `people.${index}.${role}`,
          fieldPath: ["labels", role],
        }}
      />
    );
  });
}
