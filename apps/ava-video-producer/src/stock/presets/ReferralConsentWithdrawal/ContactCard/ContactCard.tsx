import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, getRowTop } from "../consentLayout.constants";
import { useContactLabels } from "./useContactLabels";
import { useStrictStatus } from "./useStrictStatus";
import type { Input } from "../ReferralConsentWithdrawal.schema";
import type { ContactPose } from "../useConsentScene";
import type { ReactNode } from "react";

type Props = { contact: ContactPose; input: Input; accent: string };

/**
 * A contact the worker has prepared. It says whether it may still be made, and
 * once it is set aside also whom or what the withdrawn permission was for.
 * It never shows a contact that took place.
 */
export function ContactCard({
  contact: pose,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const ink = useCardInk("surface");
  const radius = scales.corner(5);
  const { label, status, scope } = useContactLabels({ pose, input, radius });
  useStrictStatus({ pose, input, status });
  const { contact, slip, x, index } = pose;
  return (
    <g
      data-contact={contact.id}
      data-state={pose.status === "held" ? "held" : "prepared"}
    >
      <SteadyRect
        data-contact-card={contact.id}
        x={x}
        y={getRowTop(index)}
        width={CARD.width}
        height={CARD.height}
        rx={radius}
        fill={color.surface}
        stroke={slip.isWithdrawn ? color.highlight : accent}
      />
      {[label, status, ...(scope ? [scope] : [])].map((room) => {
        return <LabelInRoom key={room.fit.slotId} {...room} color={ink} />;
      })}
    </g>
  );
}
