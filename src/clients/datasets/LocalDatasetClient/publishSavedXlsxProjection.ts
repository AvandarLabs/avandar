import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";

async function _invalidateResyncedXlsxCache(params: {
  datasetId: DatasetId;
  workspaceId: Workspace.Id;
  userId: UserId;
}): Promise<void> {
  const { DexieRelationCache } =
    await import("@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache");
  const principal = makePrincipalKeyFromWorkspaceSession({
    workspaceId: params.workspaceId,
    userId: params.userId,
  });
  await DexieRelationCache.evict(
    [{ kind: "dataset", id: params.datasetId }],
    principal,
  );
}

/** Publishes a saved workbook view using physical types and saved choices. */
export async function publishSavedXlsxProjection({
  params,
  result,
  savedColumns,
  lease,
}: {
  params: { datasetId: DatasetId; workspaceId: Workspace.Id; userId: UserId };
  result: DuckDbLoadCsvResult | DuckDbLoadXlsxResult;
  savedColumns: readonly DatasetColumn.T[];
  lease: DatasetDuckDbLease | undefined;
}): Promise<void> {
  const { datasetId } = params;
  await _invalidateResyncedXlsxCache(params);
  const { loadSavedXlsxProjection } =
    await import("@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements");
  const replacements = await loadSavedXlsxProjection({
    datasetId,
    columns: savedColumns,
    physicalColumns: result.columns,
  });
  await DuckDbClient.loadParquet({
    tableName: datasetId,
    blob: result.parquetData,
    columnReplacements: Object.fromEntries(
      replacements.map((replacement) => {
        return [replacement.originalName, replacement];
      }),
    ),
    datasetDuckDbLease: lease,
  });
  QueryableRelationColumns.remember({
    datasetId,
    columns: "all",
    staleAt: undefined,
    projectionKey: getProjectionKey(replacements),
  });
}
