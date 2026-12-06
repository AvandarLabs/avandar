import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = {
  contact: Input["plannedContacts"][number];
  x: number;
  y: number;
  isHeld: boolean;
  status: string;
  statusKey: "held" | "withdrawn" | "permitted";
  index: number;
  color: string;
};
/** A prepared or held card never depicts a completed contact. */
export function ContactCard(props: Readonly<Props>): ReactNode {
  const { contact, x, y, isHeld, status, statusKey, index, color } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const corner = scales.corner(5);
  const container = _getCardContainer(x, y, corner);
  return (
    <g data-contact={contact.id} data-state={isHeld ? "held" : "prepared"}>
      <StockRect
        data-contact-card={contact.id}
        x={x}
        y={y}
        width={350}
        height={100}
        rx={corner}
        fill={tokens.color.surface}
        stroke={color}
      />
      <LabelSlots
        fits={[
          {
            slotId: `plannedContacts.${index}.label`,
            fieldPath: ["plannedContacts", index, "label"],
            container,
          },
          {
            slotId: `plannedContacts.${index}.status.${statusKey}`,
            fieldPath: ["labels", statusKey],
            container,
          },
        ]}
        labels={[
          [contact.label, x + 10, y + 16, 330, 12, 3],
          [status, x + 10, y + 64, 330, 12, 3],
        ]}
      />
    </g>
  );
}

function _getCardContainer(x: number, y: number, radius: number) {
  return { left: x, top: y, width: 350, height: 100, radius, stroke: 0.5 };
}
