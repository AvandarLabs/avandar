import { getHeldContactsFromInput } from "./getHeldContactsFromInput";
import { PreparedContact } from "./PreparedContact";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };
/** Each affected contact has its own held slot and handling interval. */
export function PreparedContacts({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const held = getHeldContactsFromInput(input);
  return (
    <g>
      {input.plannedContacts.map((contact, index) => {
        return (
          <PreparedContact
            key={contact.id}
            contact={contact}
            index={index}
            order={held.indexOf(contact)}
            frame={frame}
            input={input}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
