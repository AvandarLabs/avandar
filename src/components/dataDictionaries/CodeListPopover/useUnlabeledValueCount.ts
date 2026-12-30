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
  }>,
): Promise<number> {
  const result = await WorkspaceQuerySession.runQuery({
    workspaceId: options.workspaceId,
    rawSql: options.rawSql,
    signal: options.signal,
  });
  return Number(result.data[0]?.unlabeled_count ?? 0);
}

function useVerifiedCountSql(
  options: Readonly<{
    datasetId: Dataset.Id;
    columnName: string;
    codes: ColumnCodes.T;
  }>,
): string | undefined {
  const { datasetId, columnName, codes } = options;
  const [bindings] = DictionaryBindingClient.useGetAll(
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
    binding: bindings?.[0],
    locationSettings: locationQuery.isError ? undefined : locationQuery.data,
  });
}

/**
 * How many distinct values of a converted column have no label, read on
 * this device when it is first asked for. Gated on verified location
 * settings and a non-output `codes.datasetColumnId` so a stale convert
 * binding to a location output never queries `ava_raw_`. The query key
 * sits under `DatasetQueryClient`, so whatever refreshes a dataset's rows
 * refreshes the count too. Used by a converted column's code-list popover.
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
  // The SQL carries the pairs and overrides, so a changed binding or code
  // list is a new query key.
  const rawSql = useVerifiedCountSql(options);
  const { data } = useQuery({
    queryKey: [
      DatasetQueryClient.getClientName(),
      "unlabeledValueCount",
      workspace.id,
      datasetId,
      rawSql,
    ],
    meta: { persist: false },
    enabled: rawSql !== undefined,
    queryFn: ({ signal }) => {
      return _runUnlabeledValueCountQuery({
        workspaceId: workspace.id,
        rawSql: rawSql ?? "",
        signal,
      });
    },
  });
  return { count: rawSql !== undefined ? data : undefined };
}
