import { propEq } from "@avandar/utils";
import type { Input } from "./ReferralConsentWithdrawal.schema";

/**
 * The contacts whose permission is withdrawn, in the order the worker puts
 * them aside. A contact's place in it times its handling.
 */
export function getHeldContactsFromInput({
  plannedContacts,
  permissions,
}: Readonly<
  Pick<Input, "plannedContacts" | "permissions">
>): Input["plannedContacts"] {
  return plannedContacts.filter((contact) => {
    return permissions.find(propEq("id", contact.permissionId))?.withdrawn;
  });
}
