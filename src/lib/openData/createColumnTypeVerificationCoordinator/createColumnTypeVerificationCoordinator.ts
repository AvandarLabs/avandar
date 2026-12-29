import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";

/** Where one listing's column type verification stands on this page. */
export type ColumnTypeVerificationStatus = "idle" | "verifying" | "failed";

/** Runs and tracks column type verifications, one at a time per listing. */
export type ColumnTypeVerificationCoordinator = Readonly<{
  getStatus: (
    catalogListingId: DataCatalogListing.Id,
  ) => ColumnTypeVerificationStatus;
  /** Whether a verification of this listing was started on this page. */
  hasAttempted: (catalogListingId: DataCatalogListing.Id) => boolean;
  /**
   * Verifies a listing's column types, or joins the verification already
   * running for it. A listing whose last attempt failed is tried again.
   *
   * @throws When the verification fails.
   */
  verify: (catalogListingId: DataCatalogListing.Id) => Promise<void>;
  /** Calls `listener` whenever any listing's status changes. */
  subscribe: (listener: () => void) => () => void;
}>;

type VerificationCoordinatorOptions = {
  verify: (catalogListingId: DataCatalogListing.Id) => Promise<void>;
  onVerified: (catalogListingId: DataCatalogListing.Id) => void;
  onFailed?: (catalogListingId: DataCatalogListing.Id) => void;
};

type VerificationCoordinatorState = {
  runningVerifications: Map<DataCatalogListing.Id, Promise<void>>;
  failedListingIds: Set<DataCatalogListing.Id>;
  attemptedListingIds: Set<DataCatalogListing.Id>;
  listeners: Set<() => void>;
};

function _notifyListeners(listeners: ReadonlySet<() => void>): void {
  listeners.forEach((listener) => {
    listener();
  });
}

async function _runListingVerification({
  catalogListingId,
  options,
  state,
}: {
  catalogListingId: DataCatalogListing.Id;
  options: Readonly<VerificationCoordinatorOptions>;
  state: VerificationCoordinatorState;
}): Promise<void> {
  try {
    await options.verify(catalogListingId);
    options.onVerified(catalogListingId);
  } catch (error) {
    state.failedListingIds.add(catalogListingId);
    options.onFailed?.(catalogListingId);
    throw error;
  } finally {
    state.runningVerifications.delete(catalogListingId);
    _notifyListeners(state.listeners);
  }
}

/**
 * Creates a coordinator that runs each listing's column type verification at
 * most once at a time on this page, so the catalog's dwell timer and its
 * "Add to workspace" button share one run instead of starting two.
 *
 * Nothing coordinates across browsers: two people can verify the same
 * listing at once (AVA-395).
 *
 * @param options.verify - Verifies one listing's column types.
 * @param options.onVerified - Called after a listing's types are written.
 * @param options.onFailed - Called after a listing's verification fails,
 *   which may have marked the listing invalid.
 */
export function createColumnTypeVerificationCoordinator(
  options: VerificationCoordinatorOptions,
): ColumnTypeVerificationCoordinator {
  const state: VerificationCoordinatorState = {
    runningVerifications: new Map<DataCatalogListing.Id, Promise<void>>(),
    failedListingIds: new Set<DataCatalogListing.Id>(),
    attemptedListingIds: new Set<DataCatalogListing.Id>(),
    listeners: new Set<() => void>(),
  };

  return {
    getStatus: (catalogListingId) => {
      if (state.runningVerifications.has(catalogListingId)) {
        return "verifying";
      }
      return state.failedListingIds.has(catalogListingId) ? "failed" : "idle";
    },
    hasAttempted: (catalogListingId) => {
      return state.attemptedListingIds.has(catalogListingId);
    },
    verify: (catalogListingId) => {
      const running = state.runningVerifications.get(catalogListingId);
      if (running !== undefined) {
        return running;
      }
      state.attemptedListingIds.add(catalogListingId);
      state.failedListingIds.delete(catalogListingId);
      const verification = _runListingVerification({
        catalogListingId,
        options,
        state,
      });
      state.runningVerifications.set(catalogListingId, verification);
      _notifyListeners(state.listeners);
      return verification;
    },
    subscribe: (listener) => {
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
  };
}
