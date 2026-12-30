import { where } from "@avandar/utils";
import { useQuery } from "@tanstack/react-query";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { buildUnlabeledValueCountSql } from "@/components/dataDictionaries/CodeListPopover/buildUnlabeledValueCountSql/buildUnlabeledValueCountSql";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { getStoredDatasetColumns } from "@/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { useLocationScopedReadKey } from "@/views/DataManagerApp/ApplyDictionariesView/useLocationScopedReadKey";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";

type VerifiedCountSqlOptions = Readonly<{
  datasetId: Dataset.Id;
  columnName: string;
  codes: ColumnCodes.T;
  binding: DictionaryBinding.T | undefined;
  locationSettings: DatasetGeocodingBinding.T | null | undefined;
}>;

/** The binding's conversion, as the count needs it. */
function _toConversion({
  codes,
  binding,
}: Readonly<{
  codes: ColumnCodes.T;
  binding: DictionaryBinding.T;
}>): Parameters<typeof buildUnlabeledValueCountSql>[0]["conversion"] {
  return {
    datasetColumnId: codes.datasetColumnId,
    direction: binding.direction,
    pairs: [...codes.pairs].map((pair) => {
      return { ...pair, acceptedSpellings: [...pair.acceptedSpellings] };
    }),
    isOrdered: codes.isOrdered,
    overrides: binding.valueOverrides,
    keepsOriginalAs: undefined,
    outputDataType: "varchar",
    inputDataType: undefined,
  };
}

/**
 * Builds the raw count SQL only after location settings are verified and
 * `codes.datasetColumnId` is confirmed not to be a bound location output.
 */
function _buildVerifiedCountSql(
  options: VerifiedCountSqlOptions,
): string | undefined {
  const { datasetId, columnName, codes, binding, locationSettings } = options;
  if (
    binding?.mode !== "convert" ||
    locationSettings === undefined ||
    getStoredDatasetColumns({
      columns: [{ id: codes.datasetColumnId }],
      binding: locationSettings,
    }).length === 0
  ) {
    return undefined;
  }
  return buildUnlabeledValueCountSql({
    datasetId,
    columnName,
    conversion: _toConversion({ codes, binding }),
  });
}

async function _runUnlabeledValueCountQuery(
  options: Readonly<{
    workspaceId: Workspace.Id;
    rawSql: string;
    signal: AbortSignal;
    isScopeCurrent: () => boolean;
  }>,
): Promise<number> {
  if (!options.isScopeCurrent()) {
    throw new DOMException("Aborted", "AbortError");
  }
  const guard = LocationReadScopeGuard.createAbortGuard({
    isScopeCurrent: options.isScopeCurrent,
    parentSignal: options.signal,
  });
  try {
    const result = await WorkspaceQuerySession.runQuery({
      workspaceId: options.workspaceId,
      rawSql: options.rawSql,
      signal: guard.signal,
    });
    if (!guard.isCurrent()) {
      throw new DOMException("Aborted", "AbortError");
    }
    return Number(result.data[0]?.unlabeled_count ?? 0);
  } finally {
    guard.stopListening();
  }
}

function useVerifiedCountSql(
  options: Readonly<{
    datasetId: Dataset.Id;
    columnName: string;
    codes: ColumnCodes.T;
  }>,
): string | undefined {
  const { datasetId, columnName, codes } = options;
  const [bindings, , bindingsQuery] = DictionaryBindingClient.useGetAll(
    where("dataset_column_id", "eq", codes.datasetColumnId),
  );
  const locationQuery = useQuery({
    ...CatalogReads.getGeocodingBindingQuery(datasetId),
    ...ALWAYS_REFETCH_ON_MOUNT,
  });
  return _buildVerifiedCountSql({
    datasetId,
    columnName,
    codes,
    binding: bindingsQuery.isError ? undefined : bindings?.[0],
    locationSettings: locationQuery.isError ? undefined : locationQuery.data,
  });
}

/**
 * How many distinct values of a converted column have no label, read on
 * this device when it is first asked for. Gated on verified location
 * settings, non-errored binding state, a non-output `codes.datasetColumnId`,
 * and active `LocationReadScope` identity so stale bindings or cached counts
 * never bleed across access changes. Used by a converted column's popover.
 */
export function useUnlabeledValueCount(
  options: Readonly<{
    datasetId: Dataset.Id;
    columnName: string;
    codes: ColumnCodes.T;
  }>,
): { count: number | undefined } {
  const workspace = useCurrentWorkspace();
  const { datasetId } = options;
  // The SQL carries the pairs and overrides, and `scopedKey` binds it to
  // the active authenticated scope so cache entries never cross users.
  const rawSql = useVerifiedCountSql(options);
  const { key: scopedKey, isScopeCurrent } = useLocationScopedReadKey({
    workspaceId: workspace.id,
    datasetId,
    inputSignature: rawSql,
  });
  const isQueryEnabled = rawSql !== undefined && scopedKey !== undefined;
  const { data } = useQuery({
    queryKey: [
      DatasetQueryClient.getClientName(),
      "unlabeledValueCount",
      workspace.id,
      datasetId,
      scopedKey,
      rawSql,
    ],
    meta: { persist: false },
    enabled: isQueryEnabled,
    queryFn: ({ signal }) => {
      return _runUnlabeledValueCountQuery({
        workspaceId: workspace.id,
        rawSql: rawSql ?? "",
        signal,
        isScopeCurrent: () => {
          return isScopeCurrent();
        },
      });
    },
  });
  return { count: isQueryEnabled ? data : undefined };
}
