/**
 * Sentinel error thrown exclusively when `HostContracts` or `SessionContracts`
 * rejects a snapshot payload, distinguishing schema rejection from transport
 * errors.
 */
export class InvalidHostSnapshotError extends Error {
  constructor() {
    super("Invalid host snapshot");
  }
}
