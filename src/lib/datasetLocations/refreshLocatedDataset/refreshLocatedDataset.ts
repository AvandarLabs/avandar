import { noop, promiseMapSequential } from "@avandar/utils";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  DATASET_ROW_FILTER,
  getDatasetAccessFilter,
  getLocatedDatasetRecordFilters,
  getWorkspaceLocationFilters,
} from "@/lib/datasetLocations/refreshLocatedDataset/locatedDatasetQueryFilters";
import { isJobTicketCurrent } from "@/lib/jobs/isJobTicketCurrent";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Query, QueryClient, QueryFilters } from "@tanstack/react-query";

/** The dataset whose locations changed, and the session that changed them. */
export type RefreshLocatedDatasetContext = Readonly<{
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  ticket: Readonly<JobTicket>;
  /** The finished run, when a run changed them, so it is refreshed once. */
  jobId?: BackgroundJob.Id;
}>;

type RefreshTarget = Readonly<{
  queryClient: QueryClient;
  context: RefreshLocatedDatasetContext;
}>;

type RefreshStep = RefreshTarget &
  Readonly<{
    /** Whether the person is known to have access to the dataset right now. */
    canRead: () => boolean;
  }>;

/** The refreshes of finished runs, by session and run. */
type JobRefreshes = Readonly<{
  finished: Set<string>;
  running: Map<string, Readonly<{ revision: number; done: Promise<unknown> }>>;
}>;

const jobRefreshesByClient = new WeakMap<QueryClient, JobRefreshes>();

function _assertTicketCurrent(ticket: Readonly<JobTicket>): void {
  if (!isJobTicketCurrent(ticket)) {
    throw new Error("The session ended before the dataset was refreshed");
  }
}

function _assertCanRead(canRead: () => boolean): void {
  if (!canRead()) {
    throw new Error("Access to the dataset ended before it was refreshed");
  }
}

/** The queries that show the dataset's locations, rows, or lookups left. */
function _getAffectedFilters(
  context: RefreshLocatedDatasetContext,
): QueryFilters[] {
  return [
    ...Object.values(getLocatedDatasetRecordFilters(context.datasetId)),
    DATASET_ROW_FILTER,
    ...getWorkspaceLocationFilters(context.workspaceId),
  ];
}

function _findAffectedQueries(options: RefreshTarget): Query[] {
  return _getAffectedFilters(options.context).flatMap((filter) => {
    return options.queryClient.getQueryCache().findAll(filter);
  });
}

/** Throws when a query on screen still shows what it read before. */
function _assertReadAgain(
  options: Readonly<{
    queryClient: QueryClient;
    filters: QueryFilters;
    failedBefore?: ReadonlySet<Query>;
  }>,
): void {
  const { queryClient, filters, failedBefore } = options;
  const isLeftBehind = queryClient
    .getQueryCache()
    .findAll({ ...filters, type: "active" })
    .some((query) => {
      return query.state.isInvalidated && !failedBefore?.has(query);
    });
  if (isLeftBehind) {
    throw new Error("A view of the dataset could not be refreshed");
  }
}

/**
 * Marks each affected query still reading stale again once it answers. Its
 * read began before the change, and answering clears the mark it has now. A
 * view showing that answer reads again, if the person can still read.
 */
function _markStaleOnceAnswered(options: RefreshStep): void {
  const { canRead, queryClient } = options;
  _findAffectedQueries(options)
    .filter((query) => {
      return query.state.fetchStatus !== "idle";
    })
    .forEach(({ promise, queryKey }) => {
      void promise?.then(() => {
        return queryClient.invalidateQueries({
          queryKey,
          exact: true,
          refetchType: canRead() ? "active" : "none",
        });
      }, noop);
    });
}

/**
 * Marks everything the change affects stale without reading it, so nothing is
 * requested for a person who can no longer read the dataset, and a refresh
 * that fails leaves nothing old marked fresh.
 */
async function _markStale(options: RefreshStep): Promise<void> {
  const { context, queryClient } = options;
  const { found } = getLocatedDatasetRecordFilters(context.datasetId);
  // A view waiting for its first read keeps it, so that it still gets an
  // answer when this refresh goes no further.
  await queryClient.cancelQueries({ ...found, type: "inactive" });
  _assertTicketCurrent(context.ticket);
  _markStaleOnceAnswered(options);
  await Promise.all(
    _getAffectedFilters(context).map((filter) => {
      return queryClient.invalidateQueries({ ...filter, refetchType: "none" });
    }),
  );
}

/**
 * Starts the reads that marking the settings and found locations stale
 * stopped. A view left with neither an answer nor a read would wait forever,
 * and each of these reads checks access for itself.
 */
function _restartStoppedReads(options: RefreshTarget): void {
  const { context, queryClient } = options;
  const { found, settings } = getLocatedDatasetRecordFilters(context.datasetId);
  [settings, found].forEach((filter) => {
    void queryClient.refetchQueries({
      ...filter,
      type: "active",
      fetchStatus: "idle",
      predicate: ({ state }) => {
        return state.status === "pending";
      },
    });
  });
}

/** Reads the records on screen again, settings before what depends on them. */
async function _rereadRecords(options: RefreshStep): Promise<void> {
  const { canRead, context, queryClient } = options;
  const filters = getLocatedDatasetRecordFilters(context.datasetId);
  await promiseMapSequential(
    [filters.settings, filters.found, filters.columns, filters.dataset],
    async (filter) => {
      // Invalidating alone would let a first read still in flight finish and
      // keep its old answer. Other code may be awaiting a read nobody shows.
      await queryClient.cancelQueries({ ...filter, type: "active" });
      await queryClient.invalidateQueries(filter);
      _assertCanRead(canRead);
      _assertReadAgain({ queryClient, filters: filter });
    },
  );
}

/**
 * Reads every row, map, count and allowance on screen again. A cancelled read
 * is always restarted, even in a session that just ended, because the view
 * that showed it would otherwise wait forever.
 */
async function _rereadRows(
  options: RefreshStep & Readonly<{ failedBefore: ReadonlySet<Query> }>,
): Promise<void> {
  const { canRead, context, failedBefore, queryClient } = options;
  const workspaceFilters = getWorkspaceLocationFilters(context.workspaceId);
  const filters = [DATASET_ROW_FILTER, ...workspaceFilters];
  await Promise.all(
    filters.map((filter) => {
      return queryClient.cancelQueries(filter);
    }),
  );
  await Promise.all([
    invalidateDatasetRowQueries(queryClient),
    ...workspaceFilters.map((filter) => {
      return queryClient.invalidateQueries(filter);
    }),
  ]);
  _assertCanRead(canRead);
  filters.forEach((filter) => {
    _assertReadAgain({ queryClient, filters: filter, failedBefore });
  });
}

/** Asks the server whether this person can read the dataset now. */
async function _confirmAccess(
  options: RefreshTarget,
): Promise<LocationReadScopeTicket> {
  const { context, queryClient } = options;
  const { datasetId, ticket, workspaceId } = context;
  if (ticket.scope.platform === "desktop") {
    // The desktop app reads its own copy of these records and cannot update
    // it on request, so reading again now would show the old locations.
    throw new Error("The desktop copy of the dataset cannot be refreshed");
  }
  await queryClient.invalidateQueries({
    ...getDatasetAccessFilter(workspaceId),
    refetchType: "none",
  });
  _assertTicketCurrent(ticket);
  const readTicket = await LocationReadScope.authorizeDatasetRead({
    workspaceId,
    datasetId,
  });
  _assertTicketCurrent(ticket);
  LocationReadScope.assertCurrent(readTicket);
  return readTicket;
}

async function _runRefresh(options: RefreshTarget): Promise<void> {
  const { ticket } = options.context;
  // A view that failed before and shows nothing, such as a query with a
  // mistake in it, fails again for its own reason and says nothing about this
  // refresh. Stopping a read can make another one fail, so look first.
  const failedBefore = new Set(
    _findAffectedQueries(options).filter(({ state }) => {
      return state.status === "error" && state.data === undefined;
    }),
  );
  let readTicket: LocationReadScopeTicket | undefined;
  const canRead = () => {
    return (
      readTicket !== undefined &&
      isJobTicketCurrent(ticket) &&
      LocationReadScope.isCurrent(readTicket)
    );
  };
  const step = { ...options, canRead };
  await _markStale(step);
  try {
    readTicket = await _confirmAccess(options);
    await _rereadRecords(step);
    await _rereadRows({ ...step, failedBefore });
  } catch (error) {
    _restartStoppedReads(options);
    throw error;
  }
}

function _getJobRefreshes(queryClient: QueryClient): JobRefreshes {
  const existing = jobRefreshesByClient.get(queryClient);
  if (existing !== undefined) {
    return existing;
  }
  const created: JobRefreshes = { finished: new Set(), running: new Map() };
  jobRefreshesByClient.set(queryClient, created);
  return created;
}

async function _runJobRefreshOnce(
  options: RefreshTarget & Readonly<{ jobId: BackgroundJob.Id }>,
): Promise<void> {
  const { context, jobId, queryClient } = options;
  const { revision, scope } = context.ticket;
  const { finished, running } = _getJobRefreshes(queryClient);
  const key = [
    WatchedBackgroundJobsStoreScopeHelpers.makeScopeKey(scope),
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(jobId),
  ].join(":");
  const shared = running.get(key);
  if (shared?.revision === revision) {
    await shared.done;
    return;
  }
  // The views of a run already refreshed are current, but the person may have
  // lost the dataset since.
  const refresh = {
    revision,
    done: finished.has(key)
      ? _confirmAccess({ queryClient, context })
      : _runRefresh({ queryClient, context }),
  };
  running.set(key, refresh);
  try {
    await refresh.done;
    finished.add(key);
  } finally {
    if (running.get(key) === refresh) {
      running.delete(key);
    }
  }
}

/**
 * Reads everything that shows a dataset's locations again after they changed:
 * its settings, found locations and columns, every row query, the workspace's
 * maps, and the lookups left. Used when a run finishes and when a person saves
 * a location or the settings.
 *
 * Resolves once every view on screen shows the change. Rejects when the
 * session or access to the dataset ended, when a view could not be read again,
 * and always on the desktop. What was not read again then stays marked stale.
 * Everyone who passes the same `jobId` shares one refresh, whoever comes later
 * only has their access checked, and a failed refresh can be tried again.
 */
export async function refreshLocatedDataset(
  queryClient: QueryClient,
  context: RefreshLocatedDatasetContext,
): Promise<void> {
  const { jobId, ticket } = context;
  _assertTicketCurrent(ticket);
  await (jobId === undefined
    ? _runRefresh({ queryClient, context })
    : _runJobRefreshOnce({ queryClient, context, jobId }));
}
