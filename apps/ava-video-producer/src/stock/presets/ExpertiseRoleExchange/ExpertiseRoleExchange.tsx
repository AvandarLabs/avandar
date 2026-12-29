import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { ExchangeHands } from "./ExchangePeople/ExchangeHands";
import { ExchangePeople } from "./ExchangePeople/ExchangePeople";
import { ExchangeTable } from "./ExchangeTable/ExchangeTable";
import { ActivityWords } from "./ExchangeWords/ActivityWords";
import { ExchangeSummary } from "./ExchangeWords/ExchangeSummary";
import { useExchangeScene } from "./useExchangeScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExpertiseRoleExchange.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/** The name of the example, over everything else. */
const EXAMPLE = { y: 34, bottom: 60, width: 840, maxLines: 2 };

/**
 * Two people at one table who keep their seats, names and jobs. Each shows the
 * other one topic, and the board between them changes hands before the roles
 * do.
 */
export function ExpertiseRoleExchange({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const scene = useExchangeScene({ frame, input });
  const example = { ...EXAMPLE, text: input.labels.example };
  const exampleType = useRoomyType({ step: "xs", rooms: [example] });
  return (
    <g>
      <RoomyLabel
        {...example}
        x={60}
        type={exampleType}
        fit={{ slotId: "labels.example", fieldPath: ["labels", "example"] }}
      />
      <ExchangePeople {...scene} {...{ input, frame, accent }} />
      <ExchangeTable {...scene} {...{ frame, accent }} topics={input.topics} />
      <ExchangeHands {...scene} {...{ frame, accent }} people={input.people} />
      <ActivityWords
        {...scene}
        frame={frame}
        topics={input.topics}
        labels={input.labels}
      />
      <ExchangeSummary
        expertIndices={scene.expertIndices}
        {...{ input, frame }}
      />
    </g>
  );
}
