/** Lets copyStoredDataPage reread a draft found by its live check. */
export class DraftAppearedError extends Error {
  constructor() {
    super("A draft appeared before the page could be copied");
    this.name = "DraftAppearedError";
  }
}
