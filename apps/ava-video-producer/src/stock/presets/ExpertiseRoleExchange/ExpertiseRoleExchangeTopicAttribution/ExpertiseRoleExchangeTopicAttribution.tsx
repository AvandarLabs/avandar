import { ExpertiseCheckedText } from "../ExpertiseCheckedText";
import type { ExpertiseRoleExchange } from "../ExpertiseRoleExchange";
import type { ReactNode } from "react";

type Props = {
  input: Parameters<typeof ExpertiseRoleExchange>[0]["input"];
};

/** Renders the topic attribution with authored geometry. */
export function ExpertiseRoleExchangeTopicAttribution({
  input,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.topics.map((item, index) => {
        return (
          <g key={item.id} data-topic-attribution={item.id}>
            <g>
              <ExpertiseCheckedText slotId={`topics.${index}.attribution`} />
              <ExpertiseCheckedText slotId={`topics.${index}.expert`} />
              <ExpertiseCheckedText slotId={`topics.${index}.demonstrates`} />
            </g>
          </g>
        );
      })}
    </>
  );
}
