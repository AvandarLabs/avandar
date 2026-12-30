import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DuckDbDataTypeUtils } from "@/clients/DuckDbClient/DuckDbDataType";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { profileDatasetColumns } from "@/lib/dataDictionaries/profileDatasetColumns/profileDatasetColumns";
import { Logger } from "@/utils/Logger";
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

type AcceptedReadScope = Readonly<{
  inputSignature: string | undefined;
  scopeToken: string | undefined;
}>;

type StartProfileReadOptions = Readonly<{
  workspaceId: Workspace.Id;
  dataset: Dataset.T;
  profileColumns: readonly ProfileColumn[];
  scopeToken: string;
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

/** Active auth generation and epoch token, or `undefined` when signed out. */
function _getScopeToken(
  options: Readonly<{
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id | undefined;
  }>,
): string | undefined {
  if (LocationReadScope.isSignedOut()) {
    return undefined;
  }
  const generation = LocationReadScope.getSessionGeneration();
  const userId = LocationReadScope.getAuthenticatedUserId() ?? "";
  const workspaceEpoch = LocationReadScope.getWorkspaceEpoch(
    options.workspaceId,
  );
  const datasetEpoch =
    options.datasetId !== undefined
      ? LocationReadScope.getDatasetEpoch(options.datasetId)
      : 0;
  return `${generation}:${userId}:${workspaceEpoch}:${datasetEpoch}`;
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

/**
 * Ties the dataset/column signature to the `LocationReadScope` generation it
 * arrived under. Sign-out, revocation, or owner switch drops the key without
 * restarting a read until fresh columns arrive under the new scope.
 */
function useScopedReadKey(
  options: Readonly<{
    workspaceId: Workspace.Id;
    dataset: Dataset.T | undefined;
    profileColumns: readonly ProfileColumn[] | undefined;
  }>,
): Readonly<{ key: string | undefined; scopeToken: string | undefined }> {
  const { workspaceId, dataset, profileColumns } = options;
  const inputSignature = _buildInputSignature({
    workspaceId,
    dataset,
    profileColumns,
  });
  const getSnapshot = (): string | undefined => {
    return _getScopeToken({ workspaceId, datasetId: dataset?.id });
  };
  const scopeToken = useSyncExternalStore(
    LocationReadScope.subscribe,
    getSnapshot,
    getSnapshot,
  );
  const [accepted, setAccepted] = useState<AcceptedReadScope>(() => {
    return { inputSignature, scopeToken };
  });
  let acceptedScopeToken = accepted.scopeToken;
  if (accepted.inputSignature !== inputSignature) {
    acceptedScopeToken = scopeToken;
    setAccepted({ inputSignature, scopeToken });
  }
  const activeScopeToken =
    scopeToken !== undefined && acceptedScopeToken === scopeToken
      ? scopeToken
      : undefined;
  const key =
    activeScopeToken !== undefined && inputSignature !== undefined
      ? `${activeScopeToken}|${inputSignature}`
      : undefined;
  return { key, scopeToken: activeScopeToken };
}

function _createScopeGuard(
  options: Readonly<{
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id;
    scopeToken: string;
  }>,
): Readonly<{
  signal: AbortSignal;
  isCurrent: () => boolean;
  dispose: () => void;
}> {
  let isActive = true;
  const controller = new AbortController();
  const isCurrent = (): boolean => {
    return (
      isActive &&
      _getScopeToken({
        workspaceId: options.workspaceId,
        datasetId: options.datasetId,
      }) === options.scopeToken
    );
  };
  const unsubscribe = LocationReadScope.subscribe(() => {
    if (!isCurrent()) {
      isActive = false;
      controller.abort();
    }
  });
  return {
    signal: controller.signal,
    isCurrent,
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
  const guard = _createScopeGuard({
    workspaceId: options.workspaceId,
    datasetId: options.dataset.id,
    scopeToken: options.scopeToken,
  });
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
    });
  return guard.dispose;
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
  const { key, scopeToken } = useScopedReadKey({
    workspaceId: workspace.id,
    dataset,
    profileColumns,
  });
  const [read, setRead] = useState<TaggedRead>({
    key: undefined,
    profiles: { status: "reading" },
  });
  useEffect(() => {
    if (!dataset || !profileColumns || !scopeToken || key === undefined) {
      return;
    }
    // Each read is tagged with its scoped key, so a late reply cannot land.
    return _startProfileRead({
      workspaceId: workspace.id,
      dataset,
      profileColumns,
      scopeToken,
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
