/**
 * Thrown before anything is written when the person who saves a member's access
 * is not a settings admin of the workspace. A component checks `instanceof` and
 * shows its own copy; the message is for logs only.
 */
export class MemberAccessPermissionError extends Error {
  /** Creates the error without naming the person or the workspace. */
  constructor() {
    super("Only a settings admin can change a member's access.");
    this.name = "MemberAccessPermissionError";
  }
}
