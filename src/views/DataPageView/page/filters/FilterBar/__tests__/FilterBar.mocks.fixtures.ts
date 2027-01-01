/** What the filter bar's tests put in place of the router and the datasets. */

/** The id of the one dataset the tests' filters read. */
export const DATASET_ID = "00000000-0000-4000-8000-000000000001";

/** The columns of that dataset, which a test may replace. */
export const datasetColumns: {
  /** The columns returned on the next render. */
  current: Array<{
    name: string;
    dataType: string;
    detectedDataType: string;
  }>;
} = { current: [] };

/** Stands in for the hook that lists the workspace's datasets. */
export function useSetupDatasets(): Array<{
  id: string;
  name: string;
  columns: typeof datasetColumns.current;
}> {
  return [{ id: DATASET_ID, name: "Cases", columns: datasetColumns.current }];
}

/** Stands in for `getRouteApi`, with a signed-in user. */
export function mockActorRoute(): {
  useRouteContext: () => { user: { id: string } };
} {
  return {
    useRouteContext: () => {
      return { user: { id: "actor" } };
    },
  };
}
