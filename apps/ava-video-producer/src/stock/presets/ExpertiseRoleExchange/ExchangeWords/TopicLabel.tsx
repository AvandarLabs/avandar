import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { getTableMiddle } from "../exchangeLayout.constants";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";

/** Between the two people, over the tools. */
const TOPIC = {
  y: 236,
  bottom: 266,
  width: 200,
  maxLines: 4,
  anchor: "middle",
} as const;

type Props = Pick<
  ExchangeScene,
  "seats" | "expertIndices" | "topicIndex" | "topicExit"
> &
  Pick<Input, "topics" | "labels"> & { frame: number };

/** What is shown, between the two people who look at it. */
export function TopicLabel({
  seats,
  topics,
  topicIndex,
}: Readonly<Pick<Props, "seats" | "topics" | "topicIndex">>): ReactNode {
  const type = useRoomyType({
    step: "xs",
    rooms: topics.map(({ label }) => {
      return { ...TOPIC, text: label };
    }),
  });
  return (
    <RoomyLabel
      {...TOPIC}
      text={topics[topicIndex].label}
      x={getTableMiddle(seats)}
      type={type}
      fit={{
        slotId: `topics.${topicIndex}.activeLabel`,
        fieldPath: ["topics", topicIndex, "label"],
      }}
    />
  );
}
