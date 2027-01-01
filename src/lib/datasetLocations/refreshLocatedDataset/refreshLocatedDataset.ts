import { promiseMapSequential } from "@avandar/utils";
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
import type { Query, QueryClient, QueryFilters } from "@tanstack/react-query";

/** The dataset whose locations changed, and the session that changed them. */
export type RefreshLocatedDatasetContext = Readonly<{
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  ticket: Readonly<JobTicket>;
  /** The finished run, when a run changed them, so it is refreshed once. */
  jobId?: BackgroundJob.Id;
}>;

type RefreshStep = Readonly<{
  queryClient: QueryClient;
  /** Throws once the session or the access the refresh began under ended. */
  assertCurrent: () => void;
}>;

/** The refreshes of finished runs, by session and run. */
type JobRefreshes = Readonly<{
  finished: Set<string>;
  running: Map<string, Readonly<{ revision: number; done: Promise<void> }>>;
}>;

const jobRefreshesByClient = new WeakMap<QueryClient, JobRefreshes>();

function _assertTicketCurrent(ticket: Readonly<JobTicket>): void {
  if (!isJobTicketCurrent(ticket)) {
    throw new Error("The session ended before the dataset was refreshed");
  }
}

/** Throws when a query on screen still shows what it read before. */
function _assertReadAgain(
  options: Readonly<{
    queryClient: QueryClient;
    filters: QueryFilters;
    wasFailing?: ReadonlySet<Query>;
  }>,
): void {
  const { queryClient, filters, wasFailing } = options;
  const isLeftBehind = queryClient
    .getQueryCache()
    .findAll({ ...filters, type: "active" })
    .some((query) => {
      return query.state.isInvalidated && !wasFailing?.has(query);
    });
  if (isLeftBehind) {
    throw new Error("A view of the dataset could not be refreshed");
  }
}

/**
 * Marks the dataset's own records stale without reading them, so nothing is
 * requested for a person who can no longer read the dataset.
 */
async function _markRecordsStale(
  options: RefreshStep & Readonly<{ datasetId: Dataset.Id }>,
): Promise<void> {
  const { assertCurrent, datasetId, queryClient } = options;
  const filters = getLocatedDatasetRecordFilters(datasetId);
  await queryClient.cancelQueries(filters.found);
  assertCurrent();
  await promiseMapSequential(
    [filters.found, filters.settings, filters.columns, filters.dataset],
    async (filter) => {
      await queryClient.invalidateQueries({ ...filter, refetchType: "none" });
      assertCurrent();
    },
  );
}

/** Reads the records on screen again, settings before what depends on them. */
async function _rereadRecords(
  options: RefreshStep & Readonly<{ datasetId: Dataset.Id }>,
): Promise<void> {
  const { assertCurrent, datasetId, queryClient } = options;
  const filters = getLocatedDatasetRecordFilters(datasetId);
  await promiseMapSequential(
    [filters.settings, filters.found, filters.columns, filters.dataset],
    async (filter) => {
      // Invalidating alone would let a first read still in flight finish and
      // keep its old answer. Other code may be awaiting a read nobody shows.
      await queryClient.cancelQueries({ ...filter, type: "active" });
      await queryClient.invalidateQueries(filter);
      assertCurrent();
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
  options: RefreshStep & Readonly<{ workspaceId: Workspace.Id }>,
): Promise<void> {
  const { assertCurrent, queryClient, workspaceId } = options;
  const workspaceFilters = getWorkspaceLocationFilters(workspaceId);
  const filters = [DATASET_ROW_FILTER, ...workspaceFilters];
  // A view that failed before, such as a query with a mistake in it, fails
  // again for its own reason and says nothing about this refresh.
  const wasFailing = new Set(
    filters
      .flatMap((filter) => {
        return queryClient.getQueryCache().findAll(filter);
      })
      .filter((query) => {
        return query.state.status === "error";
      }),
  );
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
  assertCurrent();
  filters.forEach((filter) => {
    _assertReadAgain({ queryClient, filters: filter, wasFailing });
  });
}

async function _runRefresh(
  queryClient: QueryClient,
  context: RefreshLocatedDatasetContext,
): Promise<void> {
  const { datasetId, ticket, workspaceId } = context;
  const assertSession = () => {
    _assertTicketCurrent(ticket);
  };
  await _markRecordsStale({
    queryClient,
    datasetId,
    assertCurrent: assertSession,
  });
  if (ticket.scope.platform === "desktop") {
    // The desktop app reads its own copy of these records and cannot update
    // it on request, so reading again now would show the old locations.
    throw new Error("The desktop copy of the dataset cannot be refreshed");
  }
  await queryClient.invalidateQueries({
    ...getDatasetAccessFilter(workspaceId),
    refetchType: "none",
  });
  assertSession();
  const readTicket = await LocationReadScope.authorizeDatasetRead({
    workspaceId,
    datasetId,
  });
  const assertCurrent = () => {
    assertSession();
    LocationReadScope.assertCurrent(readTicket);
  };
  assertCurrent();
  await _rereadRecords({ queryClient, datasetId, assertCurrent });
  await _rereadRows({ queryClient, workspaceId, assertCurrent });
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
  options: Readonly<{
    queryClient: QueryClient;
    context: RefreshLocatedDatasetContext;
    jobId: BackgroundJob.Id;
  }>,
): Promise<void> {
  const { context, jobId, queryClient } = options;
  const { revision, scope } = context.ticket;
  const { finished, running } = _getJobRefreshes(queryClient);
  const key = [
    WatchedBackgroundJobsStoreScopeHelpers.makeScopeKey(scope),
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(jobId),
  ].join(":");
  if (finished.has(key)) {
    return;
  }
  const shared = running.get(key);
  if (shared?.revision === revision) {
    return await shared.done;
  }
  const refresh = { revision, done: _runRefresh(queryClient, context) };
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
 * and always on the desktop. Everyone who passes the same `jobId` shares one
 * refresh, and a failed one can be tried again.
 */
export async function refreshLocatedDataset(
  queryClient: QueryClient,
  context: RefreshLocatedDatasetContext,
): Promise<void> {
  const { jobId, ticket } = context;
  _assertTicketCurrent(ticket);
  await (jobId === undefined
    ? _runRefresh(queryClient, context)
    : _runJobRefreshOnce({ queryClient, context, jobId }));
}
