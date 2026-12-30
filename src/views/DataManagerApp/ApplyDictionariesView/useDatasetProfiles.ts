import { useEffect, useMemo, useState } from "react";
import { DuckDbDataTypeUtils } from "@/clients/DuckDbClient/DuckDbDataType";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { profileDatasetColumns } from "@/lib/dataDictionaries/profileDatasetColumns/profileDatasetColumns";
import { Logger } from "@/utils/Logger";
import { useLocationScopedReadKey } from "@/views/DataManagerApp/ApplyDictionariesView/useLocationScopedReadKey";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Where reading a dataset's columns has got to. */
export type DatasetProfiles =
  | { status: "reading" }
  | { status: "ready"; profiles: readonly ColumnProfile.T[] }
  | { status: "failed" };

/** A read and the scoped dataset and columns it is for. */
type TaggedRead = { key: string | undefined; profiles: DatasetProfiles };

/** A column to profile: its id, name, and the type its values are stored as. */
type ProfileColumn = {
  id: DatasetColumn.Id;
  name: string;
  dataType: DatasetColumn.T["dataType"];
};

type StartProfileReadOptions = Readonly<{
  workspaceId: Workspace.Id;
  dataset: Dataset.T;
  profileColumns: readonly ProfileColumn[];
  isScopeCurrent: () => boolean;
  onRead: (profiles: DatasetProfiles) => void;
}>;

/**
 * The type a column's values are stored as. A converted column is read as
 * stored, so it takes the type its binding replaced or, without one, the
 * type detected in the data, not the type its conversion gives it.
 */
function _getStoredDataType({
  column,
  convertBinding,
}: {
  column: DatasetColumn.T;
  convertBinding: DictionaryBinding.T | undefined;
}): DatasetColumn.T["dataType"] {
  if (!convertBinding) {
    return column.dataType;
  }
  return (
    convertBinding.replacedDataType ??
    DuckDbDataTypeUtils.toAvaDataType(column.detectedDataType)
  );
}

/** The columns to profile, in the dataset's order, by their stored types. */
function _toProfileColumns({
  columns,
  bindings,
}: {
  columns: readonly DatasetColumn.T[];
  bindings: readonly DictionaryBinding.T[];
}): ProfileColumn[] {
  const convertBindingByColumnId = new Map(
    bindings.flatMap((binding) => {
      return binding.mode === "convert"
        ? [[binding.datasetColumnId, binding] as const]
        : [];
    }),
  );
  return [...columns]
    .sort((columnA, columnB) => {
      return columnA.columnIdx - columnB.columnIdx;
    })
    .map((column) => {
      return {
        id: column.id,
        name: column.name,
        dataType: _getStoredDataType({
          column,
          convertBinding: convertBindingByColumnId.get(column.id),
        }),
      };
    });
}

/** The columns to profile, kept while the columns and bindings are. */
function useProfileColumns({
  columns,
  bindings,
}: {
  columns: readonly DatasetColumn.T[] | undefined;
  bindings: readonly DictionaryBinding.T[];
}): ProfileColumn[] | undefined {
  return useMemo(() => {
    return columns ? _toProfileColumns({ columns, bindings }) : undefined;
  }, [columns, bindings]);
}

/** Identifies the workspace, dataset, and columns to profile. */
function _buildInputSignature(
  options: Readonly<{
    workspaceId: Workspace.Id;
    dataset: Dataset.T | undefined;
    profileColumns: readonly ProfileColumn[] | undefined;
  }>,
): string | undefined {
  const { workspaceId, dataset, profileColumns } = options;
  if (!dataset || !profileColumns) {
    return undefined;
  }
  const columnKeys = profileColumns.map((column) => {
    return `${column.id}:${column.name}:${column.dataType}`;
  });
  return `${workspaceId}:${dataset.id}:${columnKeys.join(",")}`;
}

function _createScopeGuard(
  isScopeCurrent: () => boolean,
): Readonly<{
  signal: AbortSignal;
  isCurrent: () => boolean;
  stopListening: () => void;
  dispose: () => void;
}> {
  let isActive = true;
  const controller = new AbortController();
  const isCurrent = (): boolean => {
    return isActive && isScopeCurrent();
  };
  const unsubscribe = LocationReadScope.subscribe(() => {
    if (!isCurrent()) {
      isActive = false;
      controller.abort();
      unsubscribe();
    }
  });
  return {
    signal: controller.signal,
    isCurrent,
    stopListening: unsubscribe,
    dispose: () => {
      isActive = false;
      controller.abort();
      unsubscribe();
    },
  };
}

/**
 * Profiles the columns as stored and reports the result, unless canceled or
 * invalidated by an access change before completion.
 */
function _startProfileRead(options: StartProfileReadOptions): () => void {
  if (!options.isScopeCurrent()) {
    return () => {};
  }
  const guard = _createScopeGuard(options.isScopeCurrent);
  profileDatasetColumns({
    workspaceId: options.workspaceId,
    dataset: options.dataset,
    columns: options.profileColumns.map(({ name, dataType }) => {
      return { name, dataType };
    }),
    readsRawValues: true,
    signal: guard.signal,
  })
    .then((profiles) => {
      if (guard.isCurrent()) {
        options.onRead({ status: "ready", profiles });
      }
    })
    .catch((error: unknown) => {
      if (!guard.isCurrent()) {
        return;
      }
      Logger.error(error, { devMsg: "Reading a dataset to apply failed" });
      options.onRead({ status: "failed" });
    })
    .finally(guard.stopListening);
  return guard.dispose;
}

type ProfileReadEffectOptions = Readonly<{
  workspaceId: Workspace.Id;
  dataset: Dataset.T | undefined;
  profileColumns: readonly ProfileColumn[] | undefined;
  key: string | undefined;
  isScopeCurrent: () => boolean;
}>;

function useProfileRead(options: ProfileReadEffectOptions): DatasetProfiles {
  const { workspaceId, dataset, profileColumns, key, isScopeCurrent } = options;
  const [read, setRead] = useState<TaggedRead>({
    key: undefined,
    profiles: { status: "reading" },
  });
  useEffect(() => {
    if (!dataset || !profileColumns || key === undefined) {
      return;
    }
    // Each read is tagged with its scoped key, so a late reply cannot land.
    return _startProfileRead({
      workspaceId,
      dataset,
      profileColumns,
      isScopeCurrent,
      onRead: (profiles) => {
        setRead({ key, profiles });
      },
    });
    // `key` stands for the scoped workspace, dataset, and columns to profile.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [key]);
  return key !== undefined && read.key === key
    ? read.profiles
    : { status: "reading" };
}

/**
 * Reads one dataset's columns on this device: their values and row counts,
 * for matching them to dictionary entries. A read that finishes after the
 * dataset, columns, or authenticated access scope changed, or after the view
 * closed, is dropped. It reads the values as stored, so a converted dataset
 * is matched on its codes, not on the labels its conversions show.
 */
export function useDatasetProfiles(
  options: Readonly<{
    dataset: Dataset.T | undefined;
    columns: readonly DatasetColumn.T[] | undefined;
    /** The dataset's bindings: how its converted columns are stored. */
    bindings: readonly DictionaryBinding.T[];
  }>,
): DatasetProfiles {
  const workspace = useCurrentWorkspace();
  const { dataset } = options;
  const profileColumns = useProfileColumns({
    columns: options.columns,
    bindings: options.bindings,
  });
  const { key, isScopeCurrent } = useLocationScopedReadKey({
    workspaceId: workspace.id,
    datasetId: dataset?.id,
    inputSignature: _buildInputSignature({
      workspaceId: workspace.id,
      dataset,
      profileColumns,
    }),
  });
  return useProfileRead({
    workspaceId: workspace.id,
    dataset,
    profileColumns,
    key,
    isScopeCurrent,
  });
}
