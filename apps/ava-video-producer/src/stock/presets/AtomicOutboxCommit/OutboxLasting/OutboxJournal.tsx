import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PENDING_DELIVERY_MESSAGE } from "../AtomicOutboxCommit.controls";
import { OutboxCard } from "../OutboxCard";
import { useOutboxCardBox } from "../useOutboxCardBox";
import { OutboxCardWords } from "./OutboxCardWords";
import type { Input } from "../AtomicOutboxCommit.schema";
import type { OutboxState } from "../getOutboxStateFromInput";
import type { ReactNode } from "react";

type Props = { input: Input; state: OutboxState; accent: string };

/** The journal's place: empty, or with the one ticket that waits in it. */
export function OutboxJournal({
  input: { change, showIdentifier },
  state: { isCommitted },
  accent,
}: Readonly<Props>): ReactNode {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const box = useOutboxCardBox({ side: "journal", kind: "lasting" });
  const card = { name: "journal", box };
  return isCommitted ? (
    <g data-durable-ticket={change.id} data-ticket-state="pending">
      <OutboxCard {...card} fill={color.elevated} stroke={accent} />
      <OutboxCardWords
        box={box}
        heading={{
          text: PENDING_DELIVERY_MESSAGE.message,
          fit: { slotId: "pendingDeliveryMessage", fieldPath: ["change"] },
        }}
        value={{
          text: change.after,
          slotId: "ticket.value",
          fieldPath: ["change", "after"],
        }}
        identifier={
          showIdentifier ? { text: change.id, slotId: "ticket.id" } : undefined
        }
      />
    </g>
  ) : (
    <OutboxCard {...card} fill="none" stroke={text.graphic.data.color} />
  );
}
