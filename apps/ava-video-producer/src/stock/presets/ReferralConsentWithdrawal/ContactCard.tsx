import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConsentCheckedLabel } from "./ConsentCheckedLabel";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = {
  contact: Input["plannedContacts"][number];
  index: number;
  x: number;
  y: number;
  isHeld: boolean;
  status: string;
  color: string;
};
/** A prepared or held card never depicts a completed contact. */
export function ContactCard({
  contact,
  index,
  x,
  y,
  isHeld,
  status,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-contact={contact.id} data-state={isHeld ? "held" : "prepared"}>
      <StockRect
        data-contact-card={contact.id}
        x={x}
        y={y}
        width={350}
        height={100}
        rx={scales.corner(5)}
        fill={tokens.color.surface}
        stroke={color}
      />
      <g>
        <ConsentCheckedLabel
          slotId={`plannedContacts.${index}.label`}
          text={contact.label}
          x={x + 10}
          y={y + 16}
        />
        <ConsentCheckedLabel
          slotId={`plannedContacts.${index}.status`}
          text={status}
          x={x + 10}
          y={y + 64}
        />
      </g>
    </g>
  );
}
