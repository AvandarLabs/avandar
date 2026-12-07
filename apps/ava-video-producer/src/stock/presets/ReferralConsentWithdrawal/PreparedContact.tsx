import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContactCard } from "./ContactCard";
import { ContactHandling } from "./ContactHandling";
import {
  getContactStatusWitnesses,
  getPreparedContactPose,
} from "./getPreparedContactPose";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  contact: Input["plannedContacts"][number];
  index: number;
  order: number;
};

/** The worker stops below the idle phone and deposits a preparation. */
export function PreparedContact(props: Readonly<Props>): ReactNode {
  const { frame, input, accent, contact, index, order } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const collector = useTextFitCollector();
  const options = {
    input,
    index,
    order,
    motion,
    permissionId: contact.permissionId,
  };
  const pose = getPreparedContactPose({ ...options, frame });
  // Published preflight starts at frame zero and may miss brief card states.
  const witnesses =
    collector && frame === 0 ? getContactStatusWitnesses(options) : [];
  return (
    <g>
      <ContactHandling
        contactId={contact.id}
        index={index}
        x={pose.x}
        y={pose.y}
        isAffected={order >= 0}
        isHandling={pose.isHandling}
      />
      <ContactCard
        contact={contact}
        pose={pose}
        labels={input.labels}
        witnesses={witnesses}
        index={index}
        color={order >= 0 ? tokens.color.highlight : accent}
      />
    </g>
  );
}
