import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PENDING_DELIVERY_MESSAGE } from "./AtomicOutboxCommit.controls";
import { OutboxLiteral } from "./OutboxLiteral";
import type { Input } from "./AtomicOutboxCommit.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/** The ticket's corner before the corner style scales it. */
const TICKET_CORNER = 5;

function _getTicketBox(radius: number) {
  return {
    left: 540,
    top: 235,
    width: 320,
    height: 145,
    radius,
    stroke: 0.5,
  };
}
/** A committed matching obligation remains pending for delivery. */
export function PendingDeliveryTicket({
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const ticket = _getTicketBox(scales.corner(TICKET_CORNER));
  return (
    <g data-durable-ticket={input.change.id} data-ticket-state="pending">
      <StockRect
        x={540}
        y={235}
        width={320}
        height={145}
        rx={scales.corner(TICKET_CORNER)}
        fill={tokens.color.elevated}
        stroke={accent}
      />
      <LabelSlots
        fits={[{ slotId: "pendingDeliveryMessage", fieldPath: ["change"] }]}
        labels={[[PENDING_DELIVERY_MESSAGE.message, 552, 230, 296, 14, 2]]}
      />
      <OutboxLiteral
        slotId={"ticket.value"}
        fieldPath={["change", "after"]}
        container={ticket}
        x={552}
        y={315}
        value={input.change.after}
      />
      {input.showIdentifier ? (
        <OutboxLiteral
          slotId={"ticket.id"}
          fieldPath={["change", "id"]}
          container={ticket}
          x={552}
          y={350}
          value={input.change.id}
        />
      ) : undefined}
    </g>
  );
}
