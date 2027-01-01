/** A signed-in person, dataset access, and the queries a run refreshes. */
import { where } from "@avandar/utils";
import { QueryObserver } from "@tanstack/react-query";
import { vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { GeocodingAllowanceClient } from "@/clients/datasets/GeocodingAllowanceClient/GeocodingAllowanceClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { configureWebAbortTransport } from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.webAbort.fixtures";
import { RAW_SQL_KEY_MARKER } from "@/views/DataExplorerApp/useDataQuery/isWorkspaceRawSqlDataQueryKey";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Mock, MockInstance } from "vitest";

/** The person whose run finished. */
export const OWNER_ID = "11111111-1111-4111-8111-111111111111" as User.Id;
/** The dataset the run found locations for. */
export const LOCATED_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
/** A dataset the run did not touch. */
export const OTHER_ID = "99999999-9999-4999-8999-999999999999" as Dataset.Id;
/** The workspace of both datasets. */
export const WORKSPACE_ID =
  "44444444-4444-4444-8444-444444444444" as Workspace.Id;
/** A workspace open beside the run's own. */
export const OTHER_WORKSPACE_ID =
  "55555555-5555-4555-8555-555555555555" as Workspace.Id;

/** The key of each view that shows something a run changes. */
export const LOCATED_KEYS = {
  settings: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
    datasetId: LOCATED_ID,
  }),
  found: GeocodedAddressClient.QueryKeys.getAllByDatasetId({
    datasetId: LOCATED_ID,
  }),
  columns: DatasetColumnClient.QueryKeys.getAll(
    where("dataset_id", "eq", LOCATED_ID),
  ),
  dataset: DatasetClient.QueryKeys.getById({ id: LOCATED_ID }),
  rows: [WORKSPACE_ID, "session", RAW_SQL_KEY_MARKER, "SELECT 1"],
  count: [DatasetQueryClient.getClientName(), "countMissing", LOCATED_ID],
  map: [WORKSPACE_ID, "mapLayerData", "layer"],
  featureList: ["mapLayerFeatureList", WORKSPACE_ID, "layer", "en"],
  featureCount: ["mapLayerFeatureCount", WORKSPACE_ID, "layer"],
  timeExtent: ["mapTimeExtent", WORKSPACE_ID, "SELECT 1"],
  allowance: GeocodingAllowanceClient.QueryKeys.get({
    workspaceId: WORKSPACE_ID,
  }),
} as const satisfies Record<string, QueryKey>;

/** The workspace's dataset list, which says who can read what. */
export const DATASET_LIST_KEY = DatasetClient.QueryKeys.getAll(
  where("workspace_id", "eq", WORKSPACE_ID),
);

/** The ticket of the signed-in session. */
export function getJobTicket(): JobTicket {
  const { scope, revision } = JobSession.getSnapshot();
  if (scope === undefined) {
    throw new Error("Expected a signed-in job session");
  }
  return { scope, revision };
}

/** Signs `userId` in to the job server only, on the web. */
export async function signInForJobs(
  userId: User.Id,
  fetchImpl: typeof fetch = vi.fn<typeof fetch>(),
): Promise<JobTicket> {
  configureWebAbortTransport({ userId, fetchImpl });
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
  return getJobTicket();
}

/** Signs `userId` in on the web, answering job requests with `fetchImpl`. */
export async function signIn(
  userId: User.Id = OWNER_ID,
  fetchImpl?: typeof fetch,
): Promise<JobTicket> {
  LocationReadScope.onAuthChange("SIGNED_IN", userId);
  return await signInForJobs(userId, fetchImpl);
}

/**
 * The ticket of a desktop session that stays current until mocks are restored.
 */
export function makeDesktopTicket(): JobTicket {
  vi.spyOn(JobSession, "isCurrent").mockReturnValue(true);
  return {
    scope: {
      platform: "desktop",
      userId: OWNER_ID,
      generation: 1,
      mainGeneration: 1,
    },
    revision: 1,
  };
}

/** The ticket the server's answer "this person can read it" turns into. */
export function makeReadTicket(): LocationReadScopeTicket {
  return LocationReadScope.capture({
    userId: OWNER_ID,
    workspaceId: WORKSPACE_ID,
    datasetId: LOCATED_ID,
    platform: "web",
  });
}

/** Lets the signed-in person read the dataset, and counts the checks. */
export function allowDatasetRead(): MockInstance<
  typeof LocationReadScope.authorizeDatasetRead
> {
  return vi
    .spyOn(LocationReadScope, "authorizeDatasetRead")
    .mockImplementation(async () => {
      return makeReadTicket();
    });
}

/** A query on screen, and how to take it off again. */
type ShownQuery = {
  hide: () => void;
  observer: QueryObserver<string>;
  queryFn: Mock<() => Promise<string>>;
};

/** Puts a query on screen whose reads answer "read 1", "read 2" and so on. */
export function showQuery(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    read?: (readCount: number) => Promise<string>;
  }>,
): ShownQuery {
  let readCount = 0;
  const queryFn = vi.fn(async () => {
    readCount += 1;
    return (await options.read?.(readCount)) ?? `read ${readCount}`;
  });
  const observer = new QueryObserver(options.queryClient, {
    queryKey: options.queryKey,
    queryFn,
    retry: false,
    staleTime: Infinity,
  });
  const hide = observer.subscribe(() => {});
  return { hide, observer, queryFn };
}
