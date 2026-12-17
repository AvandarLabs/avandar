import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { OutboxLiteral } from "./OutboxLiteral";
import { PendingDeliveryTicket } from "./PendingDeliveryTicket";
import { useOutboxEnclosure } from "./useOutboxEnclosure";
import type { Input } from "./AtomicOutboxCommit.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

function _getDurableCaptionFit({
  state,
  enclosure,
}: Readonly<{
  state: "before" | "after";
  enclosure: ReturnType<typeof useOutboxEnclosure>;
}>) {
  return [
    {
      slotId: `copy.${state}`,
      fieldPath: ["copy", state],
      container: enclosure,
    },
  ];
}
/** Both durable halves share one atomic frame boundary and correlation ID. */
export function OutboxDurableState({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const isCommitted = input.outcome === "commit" && frame >= 111;
  const state = isCommitted ? "after" : "before";
  const enclosure = useOutboxEnclosure();
  return (
    <g>
      <g
        data-local-durable={isCommitted}
        data-local-value={input.change[state]}
        data-correlation-id={input.change.id}
      >
        <LabelSlots
          fits={_getDurableCaptionFit({ state, enclosure })}
          labels={[[input.copy[state], 100, 250, 320, 12, 3]]}
        />
        <OutboxLiteral
          slotId={`durable.${state}`}
          fieldPath={["change", state]}
          container={enclosure}
          x={100}
          y={330}
          value={input.change[state]}
        />
        {input.showIdentifier ? (
          <OutboxLiteral
            slotId={"durable.id"}
            fieldPath={["change", "id"]}
            container={enclosure}
            x={100}
            y={350}
            value={input.change.id}
          />
        ) : undefined}
      </g>
      {isCommitted ? (
        <PendingDeliveryTicket input={input} accent={accent} />
      ) : undefined}
    </g>
  );
}
