/**
 * Thrown when a person's access is read or saved but they are not a member of
 * the workspace, for example because someone removed them in the meantime. A
 * component checks `instanceof` and shows its own copy. The message is for
 * logs only.
 */
export class WorkspaceMembershipNotFoundError extends Error {
  /** Creates the error without naming the person or the workspace. */
  constructor() {
    super("Workspace membership not found.");
    this.name = "WorkspaceMembershipNotFoundError";
  }
}
