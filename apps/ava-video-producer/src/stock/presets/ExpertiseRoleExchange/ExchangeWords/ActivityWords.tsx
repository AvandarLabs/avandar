import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { TOPIC_CUES } from "../getExchangeSchedule";
import { RoleLabels } from "./RoleLabels";
import { TopicLabel } from "./TopicLabel";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";

type Props = Pick<
  ExchangeScene,
  "seats" | "expertIndices" | "topicIndex" | "topicExit"
> &
  Pick<Input, "topics" | "labels"> & { frame: number };

/** What is shown at the table, and under each person what they do with it. */
export function ActivityWords({
  seats,
  expertIndices,
  topicIndex,
  topicExit,
  topics,
  labels,
  frame,
}: Readonly<Props>): ReactNode {
  const words = (
    <g data-topic={topicIndex} opacity={1 - topicExit}>
      <TopicLabel {...{ seats, topics, topicIndex }} />
      <RoleLabels
        {...{ seats, labels }}
        expertIndex={expertIndices[topicIndex]}
      />
    </g>
  );
  // The second topic and its roles come whole, once the board has arrived.
  if (topicIndex === 1) {
    return words;
  }
  const [cue] = TOPIC_CUES;
  return (
    <CueFadeIn {...{ frame, cue }} last={cue + 9} step="reveal">
      {topicExit < 1 ? words : undefined}
    </CueFadeIn>
  );
}
