import { ConsentSlip } from "./ConsentSlip/ConsentSlip";
import { ContactCard } from "./ContactCard/ContactCard";
import { HoldPlace } from "./HoldPlace";
import { PermissionLink } from "./PermissionLink";
import { ReferralNames } from "./ReferralNames";
import { ReferralPeople } from "./ReferralPeople";
import { SharingHistory } from "./SharingHistory";
import { useConsentScene } from "./useConsentScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A participant takes one permission back, and exactly the contacts that hang
 * on it are set aside. Everything else stays as it was, and so does the record
 * of what was shared before.
 */
export function ReferralConsentWithdrawal({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { slips, contacts, participant, worker } = useConsentScene({
    frame,
    input,
  });
  return (
    <g>
      <ReferralNames input={input} />
      {contacts.map((contact) => {
        return <HoldPlace key={contact.contact.id} contact={contact} />;
      })}
      <ReferralPeople {...{ participant, worker, accent }} />
      {slips.map((slip) => {
        return (
          <ConsentSlip key={slip.permission.id} {...{ slip, input, accent }} />
        );
      })}
      {contacts.map((contact) => {
        return (
          <ContactCard
            key={contact.contact.id}
            {...{ contact, input, accent }}
          />
        );
      })}
      {slips.map((slip) => {
        const own = contacts.filter(({ slip: { index } }) => {
          return index === slip.index;
        });
        return own.length > 0 ? (
          <PermissionLink key={slip.permission.id} slip={slip} contacts={own} />
        ) : undefined;
      })}
      {input.priorRecords.length > 0 ? (
        <SharingHistory input={input} />
      ) : undefined}
    </g>
  );
}
