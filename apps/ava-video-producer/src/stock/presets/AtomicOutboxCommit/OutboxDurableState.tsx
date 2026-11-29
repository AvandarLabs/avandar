import { useContext } from "react";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { getStockRawTextSlot } from "../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { PendingDeliveryTicket } from "./PendingDeliveryTicket";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./AtomicOutboxCommit.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

function _getOptionalIdSlot(
  slots: readonly TextSlot[] | undefined,
  showIdentifier: boolean,
) {
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  return showIdentifier
    ? getStockRawTextSlot(slots, "change.id.local")
    : undefined;
}

/** Both durable halves share one atomic frame boundary and correlation ID. */
export function OutboxDurableState({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const isCommitted = input.outcome === "commit" && frame >= 111;
  const slots = useContext(StockTextSlotsContext);
  const valueSlot = useStockRawTextSlot(
    isCommitted ? "change.after.local" : "change.before",
  );
  const idSlot = _getOptionalIdSlot(slots, input.showIdentifier);
  const localValue = isCommitted ? input.change.after : input.change.before;
  return (
    <g>
      <g
        data-local-durable={isCommitted}
        data-local-value={localValue}
        data-correlation-id={input.change.id}
      >
        <CheckedLabels
          slots={slots ?? []}
          ids={[isCommitted ? "copy.after" : "copy.before"]}
        />
        <LiteralDataText
          x={100}
          y={330}
          value={localValue}
          slotContext={valueSlot}
        />
        {input.showIdentifier ? (
          <LiteralDataText
            x={100}
            y={350}
            value={input.change.id}
            slotContext={idSlot}
          />
        ) : undefined}
      </g>
      {isCommitted ? (
        <PendingDeliveryTicket input={input} accent={accent} />
      ) : undefined}
    </g>
  );
}
