import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { ReachingArm } from "./ReachingArm";
import { useArrival } from "./useArrival";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";

type Props = Pick<
  ExchangeScene,
  "seats" | "hands" | "expertIndices" | "topicIndex" | "isPassing"
> &
  Pick<Input, "people"> & {
    frame: number;
    accent: string;
  };

const HAND_RADIUS = 4;

/** The inner arm of each person, over the table and what it holds. */
export function ExchangeHands({
  seats,
  hands,
  expertIndices,
  topicIndex,
  isPassing,
  people,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const getArrival = useArrival();
  return (
    <g data-exchange-part="hand">
      {people.map(({ id }, index) => {
        const hand = hands[index];
        const isExpert = expertIndices[topicIndex] === index;
        return (
          <CueFadeIn key={id} frame={frame} {...getArrival(index)}>
            <ReachingArm {...{ hand, accent }} shoulderX={seats[index].x} />
            <circle
              data-transfer-hand={isPassing ? "true" : undefined}
              data-hand-of={id}
              data-demonstrating-hand={isExpert ? "true" : undefined}
              data-person-id={id}
              cx={hand.x}
              cy={hand.y}
              r={HAND_RADIUS}
              fill={accent}
            />
          </CueFadeIn>
        );
      })}
    </g>
  );
}
