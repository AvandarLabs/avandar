import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { isJobTicketCurrent } from "@/lib/jobs/isJobTicketCurrent";
import { createFindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  FindLocationsServices,
  LocationsRunOwner,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * The session one window works in.
 *
 * - `connecting`: nothing was read or sent yet, because the person's session
 *   is not ready. It opens by itself once it is.
 * - `open`: `services` and `owner` keep being the same objects. `owner` is the
 *   session and the access to the dataset that the window opened with.
 * - `ended`: the person, their connection or their access to the dataset
 *   changed since. It never opens again.
 */
export type WindowSession =
  | { status: "connecting"; isOffline: boolean }
  | {
      status: "open";
      services: FindLocationsServices;
      owner: LocationsRunOwner;
    }
  | { status: "ended" };

type WindowSessionOptions = Readonly<{
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;

  /** Aborts as soon as the window closes, before it is gone from screen. */
  closeSignal: AbortSignal;
}>;

/** Takes the first ready session and access, and says when either ended. */
function useOpening(
  options: Readonly<Pick<WindowSessionOptions, "datasetId" | "workspaceId">>,
): {
  opening: LocationsRunOwner | undefined;
  hasEnded: boolean;
  isOffline: boolean;
} {
  const [opening, setOpening] = useState<LocationsRunOwner | undefined>(
    undefined,
  );
  const [hasEnded, setHasEnded] = useState(false);
  const session = useSyncExternalStore(
    JobSession.subscribe,
    JobSession.getSnapshot,
  );
  const accessToken = useSyncExternalStore(LocationReadScope.subscribe, () => {
    return LocationReadScopeGuard.getToken(options);
  });
  const isTicketCurrent = useSyncExternalStore(JobSession.subscribe, () => {
    return opening !== undefined && isJobTicketCurrent(opening.ticket);
  });
  const { revision, scope, state } = session;
  // Both changed during render, not in an effect, so an ended session is
  // never drawn once more.
  if (
    opening === undefined &&
    accessToken !== undefined &&
    scope !== undefined &&
    state === "ready"
  ) {
    const { datasetId, workspaceId } = options;
    setOpening({
      ticket: { scope, revision },
      workspaceId,
      datasetId,
      accessToken,
    });
  }
  if (
    opening !== undefined &&
    !hasEnded &&
    (!isTicketCurrent || accessToken !== opening.accessToken)
  ) {
    setHasEnded(true);
  }
  return { opening, hasEnded, isOffline: state === "suspended" };
}

/**
 * Connects one window to the app for as long as the session it opened in
 * lasts. When that ends, it stops every call and forgets the addresses that
 * were read. Mount the caller again to work in a new session, and only when
 * the person asks for it: a dataset that is still refused ends that one too.
 */
export function useWindowSession(options: WindowSessionOptions): WindowSession {
  const { closeSignal, datasetId, workspaceId } = options;
  const queryClient = useQueryClient();
  const { hasEnded, isOffline, opening } = useOpening({
    datasetId,
    workspaceId,
  });
  const [services, setServices] = useState<FindLocationsServices | undefined>(
    undefined,
  );

  useEffect(
    function connectServices() {
      if (opening === undefined || hasEnded) {
        return undefined;
      }
      const ending = new AbortController();
      setServices(
        createFindLocationsServices({
          datasetId,
          workspaceId,
          ticket: opening.ticket,
          signal: AbortSignal.any([ending.signal, closeSignal]),
          queryClient,
        }),
      );
      return () => {
        ending.abort();
        // A read that never answers would keep its query, and the addresses
        // it had read before, for whoever opens the window next.
        queryClient.removeQueries({ queryKey: ["findLocations"] });
      };
    },
    [opening, hasEnded, datasetId, workspaceId, closeSignal, queryClient],
  );

  if (hasEnded) {
    return { status: "ended" };
  }
  return opening === undefined || services === undefined
    ? { status: "connecting", isOffline }
    : { status: "open", services, owner: opening };
}
