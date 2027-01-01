import { SignedInPerson } from "@/clients/localRecords/SignedInPerson";
import { UserClient } from "@/clients/UserClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Query } from "@tanstack/react-query";

function _isProfileOfSomebodyElse({
  queryKey,
  state,
}: Readonly<Pick<Query, "queryKey" | "state">>): boolean {
  const [clientName, queryName] = queryKey;
  const profile = state.data as UserProfile.T | undefined;
  return (
    clientName === UserClient.getClientName() &&
    queryName === "getProfile" &&
    profile?.userId !== SignedInPerson.getId()
  );
}

/**
 * Keeps only the signed-in person's profile in the query cache. That profile
 * can come from the saved cache and is all they have while offline.
 *
 * `useAuth` calls it when the signed-in person changes, and
 * `AvandarQueryClientProvider` when the saved cache was restored.
 */
export function forgetProfilesOfOthers(): void {
  AvaQueryClient.removeQueries({
    type: "inactive",
    predicate: _isProfileOfSomebodyElse,
  });
  AvaQueryClient.resetQueries({ predicate: _isProfileOfSomebodyElse });
}
