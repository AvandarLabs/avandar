/**
 * Thrown when the access that is stored after a save is not the access that was
 * chosen, because someone else changed it, a group, or the rights of the person
 * saving at the same time. Part of the save may be stored. A component checks
 * `instanceof` and shows its own copy; the message is for logs only.
 */
export class MemberAccessConflictError extends Error {
  /**
   * Creates the error without naming the person or the workspace.
   *
   * @param options Takes as `cause` the refusal of the database, if it gave one.
   */
  constructor(options?: ErrorOptions) {
    super("The stored access differs from the chosen access.", options);
    this.name = "MemberAccessConflictError";
  }
}
