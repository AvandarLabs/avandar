/** Lets the editor explain why it cannot open an outdated offline copy. */
export class OfflineDraftUnavailableError extends Error {
  constructor() {
    super("The latest saved draft is unavailable offline");
  }
}
