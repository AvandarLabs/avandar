/**
 * Signals that a page copy needs publish settings available only on the web.
 */
export class CopyNeedsWebError extends Error {
  constructor() {
    super("Page copies require the web app's publish settings");
    this.name = "CopyNeedsWebError";
  }
}
