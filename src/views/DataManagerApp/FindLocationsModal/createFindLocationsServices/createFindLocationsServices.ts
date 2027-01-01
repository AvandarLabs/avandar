import { where } from "@avandar/utils";
import { APIClient } from "@/clients/APIClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodingAllowanceClient } from "@/clients/datasets/GeocodingAllowanceClient/GeocodingAllowanceClient";
import { forJobSession } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { ConsentAuditEntryClient } from "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { followUnfinishedJobs } from "@/lib/jobs/followUnfinishedJobs";
import { isJobTicketCurrent } from "@/lib/jobs/isJobTicketCurrent";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import {
  createAccessEndedError,
  createWindowGuards,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createWindowGuards";
import { invalidateLocatedDatasetQueries } from "@/views/DataManagerApp/FindLocationsModal/invalidateLocatedDatasetQueries/invalidateLocatedDatasetQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  WindowContext,
  WindowGuards,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createWindowGuards";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/** An open window and the guards its calls go through. */
type GuardedWindow = Readonly<{
  context: WindowContext;
  guards: WindowGuards;
}>;

type JobServiceName =
  | "startRun"
  | "wake"
  | "cancelRun"
  | "isRunCancelled"
  | "isOwnerCurrent"
  | "refreshRunningJobs";

/**
 * Reads the dataset's columns from the server. A refusal ends access to the
 * dataset everywhere in the app, so nothing more is sent for it.
 */
function _readDatasetColumns(
  datasetId: Dataset.Id,
): Promise<DatasetColumn.T[]> {
  return LocationReadScope.runRefusableRead({
    datasetIds: [datasetId],
    read: () => {
      return DatasetColumnClient.getAll(where("dataset_id", "eq", datasetId));
    },
  });
}

async function _readSavedSettings(datasetId: Dataset.Id) {
  const saved = await LocationReadScope.runRefusableRead({
    datasetIds: [datasetId],
    read: () => {
      return DatasetGeocodingBindingClient.getByDatasetId({ datasetId });
    },
  });
  return saved ?? undefined;
}

/** The calls that read the dataset and what the workspace has left. */
function _createReads({
  context,
  guards,
}: GuardedWindow): Pick<
  FindLocationsServices,
  | "getDatasetColumns"
  | "getSavedSettingsQuery"
  | "readSavedSettings"
  | "getAllowance"
  | "collectAddressChains"
> {
  const readInWindow = <Result>(read: () => Promise<Result>) => {
    return guards.runWithAccess({ signals: [context.signal], operation: read });
  };
  return {
    getDatasetColumns: async ({ datasetId }) => {
      guards.assertOpenFor({ datasetId });
      return readInWindow(() => {
        return _readDatasetColumns(datasetId);
      });
    },
    getSavedSettingsQuery: (datasetId) => {
      return CatalogReads.getGeocodingBindingQuery(datasetId);
    },
    readSavedSettings: () => {
      return readInWindow(() => {
        return _readSavedSettings(context.datasetId);
      });
    },
    getAllowance: async ({ workspaceId }) => {
      guards.assertOpenFor({ workspaceId });
      return readInWindow(() => {
        return GeocodingAllowanceClient.get({ workspaceId });
      });
    },
    collectAddressChains: async (options) => {
      const { datasetId, workspaceId } = options;
      guards.assertOpenFor({ datasetId, workspaceId });
      return readInWindow(() => {
        return WorkspaceQuerySession.collectAddressChains(options);
      });
    },
  };
}

/** Saves the agreed address settings for the person who opened the window. */
function _createSaveSettings({
  context,
  guards,
}: GuardedWindow): FindLocationsServices["saveSettings"] {
  const { ticket } = context;
  return async (draft) => {
    guards.assertCanSend({ datasetId: draft.datasetId });
    // Closing the window stops a save that was not sent yet. It does not
    // undo one already sent, so the caller still gets its result and can
    // refresh what shows the dataset.
    return guards.runWithAccess({
      signals: [],
      operation: () => {
        return DatasetGeocodingBindingClient.save({
          ...draft,
          // Another tab can sign someone else in while the session is read.
          canSend: (sessionUserId) => {
            return (
              sessionUserId === ticket.scope.userId && guards.canStillSend()
            );
          },
        });
      },
    });
  };
}

/** The address lookup, and the save with the refresh that follows it. */
function _createSettingsAndSearch({
  context,
  guards,
}: GuardedWindow): Pick<
  FindLocationsServices,
  "searchAddress" | "saveSettings" | "refreshLocatedDataset"
> {
  const { datasetId, queryClient, ticket, workspaceId } = context;
  return {
    searchAddress: async ({ signal, text, countryCode, language }) => {
      guards.assertCanSend({});
      const { candidates } = await guards.runWithAccess({
        signals: signal ? [context.signal, signal] : [context.signal],
        operation: (requestSignal) => {
          return APIClient.post({
            route: "geocode/search",
            body: { text, countryCode, lang: language },
            signal: requestSignal,
          });
        },
      });
      return candidates;
    },
    saveSettings: _createSaveSettings({ context, guards }),
    refreshLocatedDataset: () => {
      return invalidateLocatedDatasetQueries(queryClient, {
        datasetId,
        workspaceId,
        ticket,
      });
    },
  };
}

/**
 * Reads the person's unfinished runs and watches them. It asks the server
 * directly, because a cached query can resolve without a read when nothing
 * shows it or the app is offline.
 */
async function _refreshRunningJobs(
  options: Readonly<{ ticket: Readonly<JobTicket>; signal: AbortSignal }>,
): Promise<void> {
  const { signal, ticket } = options;
  const startedAtSequence = WatchedBackgroundJobsStore.getRetirementSequence();
  const jobs = await forJobSession(
    ticket,
    signal,
  ).getUnfinishedForCurrentUser();
  signal.throwIfAborted();
  if (!isJobTicketCurrent(ticket)) {
    throw createAccessEndedError();
  }
  followUnfinishedJobs({ ticket, jobs, startedAtSequence });
}

/**
 * The calls about a run. Only the start needs the window to be open, until it
 * is sent: a run that was started must still be returned, woken, checked or
 * cancelled after the window closes.
 */
function _createJobCalls({
  context,
  guards,
}: GuardedWindow): Pick<FindLocationsServices, JobServiceName> {
  const { ticket } = context;
  return {
    startRun: async (options) => {
      guards.assertCanSend({ datasetId: options.datasetId });
      return forJobSession(ticket).startGeocodeDataset({
        ...options,
        canSend: guards.canStillSend,
      });
    },
    wake: async ({ signal }) => {
      await forJobSession(ticket, signal).wake();
    },
    cancelRun: async ({ jobId }) => {
      await forJobSession(ticket).cancel({ jobId });
    },
    isRunCancelled: async ({ jobId, signal }) => {
      const job = await forJobSession(ticket, signal).getById({ jobId });
      return job?.status === "cancelled";
    },
    isOwnerCurrent: () => {
      // Not the ticket itself: it also ends when the same person's
      // connection is only suspended.
      return WatchedBackgroundJobsStoreScopeHelpers.isScopeAllowedByLiveSession(
        ticket.scope,
      );
    },
    refreshRunningJobs: ({ signal }) => {
      return _refreshRunningJobs({ ticket, signal });
    },
  };
}

/**
 * Connects one open Find locations window to the app. Create it once the
 * person's session is ready, and keep it for as long as the window is open.
 *
 * Every call belongs to the person, the session and the access to the
 * dataset the window was opened with. Once any of them ends, calls reject
 * and late answers are withheld, even if the person signs in again or
 * reconnects. To go on, create new services from a ready ticket.
 *
 * A changed ticket is not the only sign of that. The ticket stays the same
 * when the server refuses the dataset, or when the same person signs in again
 * in another tab. So also watch `LocationReadScopeGuard.getToken` for the
 * workspace and dataset through `LocationReadScope.subscribe`: a token other
 * than the one at creation means these services have ended. Create new ones
 * when the person asks to go on, not by itself, because a dataset that is
 * still refused ends the new ones too.
 *
 * The desktop app can read but not look up, save or start.
 */
export function createFindLocationsServices(
  context: WindowContext,
): FindLocationsServices {
  const guards = createWindowGuards(context);
  return {
    ..._createReads({ context, guards }),
    ..._createSettingsAndSearch({ context, guards }),
    ..._createJobCalls({ context, guards }),
    recordConsent: ({ workspaceId, userId, addressCount }) => {
      // Recorded for whoever agreed, even if they have since signed out.
      return ConsentAuditEntryClient.recordConsentDecision({
        workspaceId,
        userId,
        context: "find_locations",
        decision: "approved",
        mode: "clean",
        detectedPii: [],
        detectedBias: [],
        valueCount: addressCount,
        isMedical: false,
      });
    },
  };
}
