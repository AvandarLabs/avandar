import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";

/**
 * Whether a read of a dataset's locations failed because the person may not
 * read them, rather than because something went wrong. Use it to decide
 * whether asking again can help, for example before offering to try again.
 */
export function isLocationAccessRefusal(error: unknown): boolean {
  return (
    error instanceof WorkspaceMembershipDeniedError ||
    error instanceof WorkspaceRelationsDeniedError ||
    getRefusedReadStatusFromError(error) !== undefined
  );
}
