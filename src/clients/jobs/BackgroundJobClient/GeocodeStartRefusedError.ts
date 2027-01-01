import type { GeocodeStartRefusalHint } from "$/platform/ipc/contracts/BackgroundJobContracts";

/**
 * Why finding a dataset's locations did not start. Callers choose a message
 * from `kind`. `remainingLookups` is how many lookups the workspace has left
 * this month, or undefined when the server gave no usable count.
 */
export type GeocodeStartRefusal =
  | { kind: Exclude<GeocodeStartRefusalHint, "allowance_exceeded"> }
  | { kind: "allowance_exceeded"; remainingLookups: number | undefined };

/**
 * Thrown by `startGeocodeDataset` when a limit or the database refused the
 * request. It is the only failure that proves nothing started. Its message is
 * fixed and it never carries an address or the server's text.
 */
export class GeocodeStartRefusedError extends Error {
  /** The reason, safe to branch on and to log. */
  readonly refusal: GeocodeStartRefusal;
  constructor(refusal: GeocodeStartRefusal) {
    super("Finding locations was refused before it started.");
    this.name = "GeocodeStartRefusedError";
    this.refusal = refusal;
  }
}
