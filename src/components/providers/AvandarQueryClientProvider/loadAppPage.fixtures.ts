import { vi } from "vitest";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import {
  LOCATED_ID,
  OTHER_ID,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import {
  createQueryableLayer,
  EMPTY_MAP_OVERLAY,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";

const LAYER = createQueryableLayer();
const QUERY = StructuredQuery.makeEmpty();

/** The latitude a view shows for the dataset's one row. */
type LatitudeRead = Readonly<{
  latitude: unknown;
  isLoading: boolean;
  error: unknown;
}>;

/** Reads the latitude with the hook one of the app's views uses. */
export type UseLatitude = () => LatitudeRead;

type AppModules = Awaited<ReturnType<typeof _importApp>>;

/** A view whose latitude a page can show. */
export type ViewName =
  | "preview"
  | "unrelatedPreview"
  | "columnSummary"
  | "mapLayer"
  | "explorer";

/** What one page load evaluates for itself. */
export type AppPage = Readonly<{
  Provider: AppModules["AvandarQueryClientProvider"];
  queryClient: AppModules["AvaQueryClient"];
  views: Readonly<Record<ViewName, UseLatitude>>;
}>;

async function _importApp() {
  const [provider, config, datasets, map, explorer] = await Promise.all([
    import("@/components/providers/AvandarQueryClientProvider/AvandarQueryClientProvider"),
    import("@/config/AvaQueryClient"),
    import("@/clients/datasets/DatasetQueryClient"),
    import("@/views/GisApp/layers/useMapLayersData/useMapLayersData"),
    import("@/views/DataExplorerApp/useDataQuery/useDataQuery"),
  ]);
  return { ...provider, ...config, ...datasets, ...map, ...explorer };
}

function _makePreview(
  options: Readonly<{ app: AppModules; datasetId: typeof LOCATED_ID }>,
): UseLatitude {
  const { app, datasetId } = options;
  return function useLatitude() {
    const [rows, isLoading, { error }] =
      app.DatasetQueryClient.useGetPreviewData({
        datasetId,
        numRows: 10,
        workspaceId: WORKSPACE_ID,
      });
    return { latitude: rows?.[0]?.latitude, isLoading, error };
  };
}

function _makeColumnSummary(app: AppModules): UseLatitude {
  return function useLatitude() {
    const [summary, isLoading, { error }] =
      app.DatasetQueryClient.useGetColumnSummary({
        datasetId: LOCATED_ID,
        workspaceId: WORKSPACE_ID,
        columnName: "latitude",
        dataType: "varchar",
        useQueryOptions: { staleTime: Infinity, retry: false },
      });
    const latitude = summary?.mostCommonValue.value[0];
    return { latitude, isLoading, error };
  };
}

function _makeMapLayer(app: AppModules): UseLatitude {
  return function useLatitude() {
    const layerState = app
      .useMapLayersData({
        jitterSalt: "salt",
        layers: [LAYER],
        workspaceId: WORKSPACE_ID,
        overlay: EMPTY_MAP_OVERLAY,
      })
      .get(LAYER.id);
    const data = layerState?.data;
    return {
      latitude:
        data?.type === "rows" ? data.queryResult.data[0]?.latitude : undefined,
      isLoading: layerState?.isLoading ?? false,
      error: layerState?.error,
    };
  };
}

function _makeExplorer(app: AppModules): UseLatitude {
  return function useLatitude() {
    const [result, isLoading, { error }] = app.useDataQuery({
      query: QUERY,
      rawSql: `SELECT * FROM "${LOCATED_ID}"`,
      auth: "workspace",
      workspaceId: WORKSPACE_ID,
      analyticsSurface: "data_explorer",
      analyticsTrigger: "sql_submit",
    });
    return { latitude: result?.data[0]?.latitude, isLoading, error };
  };
}

/** Evaluates the app again, as a page load does, with a new query client. */
export async function loadAppPage(): Promise<AppPage> {
  vi.resetModules();
  const app = await _importApp();
  return {
    Provider: app.AvandarQueryClientProvider,
    queryClient: app.AvaQueryClient,
    views: {
      preview: _makePreview({ app, datasetId: LOCATED_ID }),
      unrelatedPreview: _makePreview({ app, datasetId: OTHER_ID }),
      columnSummary: _makeColumnSummary(app),
      mapLayer: _makeMapLayer(app),
      explorer: _makeExplorer(app),
    },
  };
}
