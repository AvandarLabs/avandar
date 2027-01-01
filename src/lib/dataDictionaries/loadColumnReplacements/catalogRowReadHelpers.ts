import { getIsOnline } from "@avandar/browser-utils";
import { makeBucketRecord } from "@avandar/utils";
import { OfflineColumnCatalog } from "@/clients/datasets/OfflineColumnCatalog/OfflineColumnCatalog";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryKey } from "@tanstack/react-query";

/** The principal an authorized workspace query ran for. */
export type WorkspaceDictionaryScope = {
  workspaceId: Workspace.Id;
  userId: User.Id;
};

type ScopedRead<Row, Id> = {
  scope: WorkspaceDictionaryScope;
  ids: readonly Id[];
  getQueryKey: (ids: readonly Id[]) => QueryKey;
  getId: (row: Row) => Id;
  read: () => Promise<Row[]>;
  emptySubsetIsComplete: boolean;
};

type ScopedRows<Row> = { rows: Row[] | undefined };

let nextReadId = 0;

/**
 * Fetches catalog rows with the exact cache as the first offline source and
 * error fallback, for example when loading a query's column replacements.
 */
export async function fetchCatalogRows<Row>(
  options: Readonly<{
    queryKey: QueryKey;
    fetch: () => Promise<Row[]>;
    readOffline?: () => Promise<Row[] | undefined>;
  }>,
): Promise<Row[]> {
  if (getIsOnline() === false) {
    const cachedRows =
      AvaQueryClient.getQueryData<Row[]>(options.queryKey) ??
      (await options.readOffline?.());
    if (cachedRows !== undefined) {
      return cachedRows;
    }
  }
  try {
    return await options.fetch();
  } catch (error) {
    const cachedRows = AvaQueryClient.getQueryData<Row[]>(options.queryKey);
    if (cachedRows === undefined) {
      throw error;
    }
    return cachedRows;
  }
}

function _getScopedKey<Row, Id>(
  options: Readonly<{ readOptions: ScopedRead<Row, Id>; id: Id }>,
): QueryKey {
  const { readOptions, id } = options;
  // Keep the generated key prefix so dictionary invalidation also covers
  // these records. The suffix keeps them out of the ordinary exact cache.
  return [
    ...readOptions.getQueryKey([id]),
    "offline-workspace",
    readOptions.scope.workspaceId,
    readOptions.scope.userId,
  ];
}

async function _readOffline<Row, Id>(
  options: Readonly<ScopedRead<Row, Id>>,
): Promise<Row[] | undefined> {
  return OfflineColumnCatalog.withAccount({
    run: async (accountId) => {
      if (accountId !== options.scope.userId) {
        return undefined;
      }
      const rows: Row[] = [];
      const hasAllRows = options.ids.every((id) => {
        const state = AvaQueryClient.getQueryState<ScopedRows<Row>>(
          _getScopedKey({ readOptions: options, id }),
        );
        if (
          state?.status !== "success" ||
          state.isInvalidated ||
          state.data?.rows === undefined
        ) {
          return false;
        }
        rows.push(...state.data.rows);
        return true;
      });
      return hasAllRows ? rows : undefined;
    },
  });
}

function _rememberRows<Row, Id extends string>({
  readOptions,
  rows,
  startedAt,
}: Readonly<{
  readOptions: ScopedRead<Row, Id>;
  rows: readonly Row[];
  startedAt: number;
}>): void {
  const rowsById = makeBucketRecord<Row, undefined, undefined>(rows, {
    keyFn: readOptions.getId,
  });
  readOptions.ids.forEach((id) => {
    const scopedKey = _getScopedKey({ readOptions, id });
    const previous = AvaQueryClient.getQueryState(scopedKey);
    if (previous && previous.dataUpdatedAt > startedAt) {
      return;
    }
    const matches = rowsById[id];
    // An omitted code list supersedes an older value without making
    // this scope complete. A binding read can prove the dataset has none.
    AvaQueryClient.setQueryData<ScopedRows<Row>>(
      scopedKey,
      {
        rows: matches ?? (readOptions.emptySubsetIsComplete ? [] : undefined),
      },
      { updatedAt: startedAt },
    );
  });
}

async function _readAndRemember<
  Row extends { workspaceId: Workspace.Id },
  Id extends string,
>(
  options: Readonly<{ readOptions: ScopedRead<Row, Id>; queryKey: QueryKey }>,
): Promise<Row[]> {
  const { readOptions, queryKey } = options;
  const cache = AvaQueryClient.getQueryCache();
  const source = cache.find({ queryKey, exact: true });
  const startedInvalidated = source?.state.isInvalidated === true;
  // An inactive entry under the same prefix witnesses each invalidation of
  // this read, including when the source was already invalidated at its start.
  const readKey = [...queryKey, "pending-offline-read", nextReadId++];
  cache.build(AvaQueryClient, { queryKey: readKey });
  let request: Promise<Row[]> | undefined;
  let startedAt = 0;
  try {
    await OfflineColumnCatalog.withAccount({
      run: async (accountId) => {
        if (accountId !== readOptions.scope.userId || getIsOnline() === false) {
          return undefined;
        }
        startedAt = Date.now();
        request = Promise.resolve().then(readOptions.read);
        return await request;
      },
      publish: (_accountId, rows) => {
        if (
          rows === undefined ||
          AvaQueryClient.getQueryState(readKey)?.isInvalidated !== false ||
          (!startedInvalidated && source?.state.isInvalidated) ||
          cache.find({ queryKey, exact: true }) !== source ||
          rows.some((row) => {
            return row.workspaceId !== readOptions.scope.workspaceId;
          })
        ) {
          return;
        }
        _rememberRows({ readOptions, rows, startedAt });
      },
    });
  } catch {
    // A failed read still rejects below. Account or cache checks only govern
    // publication of offline evidence and do not change the ordinary read.
  } finally {
    AvaQueryClient.removeQueries({ queryKey: readKey, exact: true });
  }
  return await (request ?? readOptions.read());
}

function _makeDictionaryQueryFn<
  Row extends { workspaceId: Workspace.Id },
  Id extends string,
>(
  readOptions: Readonly<ScopedRead<Row, Id>>,
): (context: Readonly<{ queryKey: QueryKey }>) => Promise<Row[]> {
  return ({ queryKey }) => {
    return getIsOnline() === false
      ? readOptions.read()
      : _readAndRemember({ readOptions, queryKey });
  };
}

/**
 * Reads a workspace query's dictionary rows, such as convert bindings for its
 * datasets.
 */
export async function readWorkspaceDictionaryRows<
  Row extends { workspaceId: Workspace.Id },
  Id extends string,
>(options: Readonly<ScopedRead<Row, Id>>): Promise<Row[]> {
  const queryKey = options.getQueryKey(options.ids);
  return fetchCatalogRows({
    queryKey,
    readOffline: () => {
      return _readOffline(options);
    },
    fetch: () => {
      // The ordinary exact key and defaults still govern deduplication and
      // freshness. Only the query function can confirm an online response.
      return AvaQueryClient.fetchQuery({
        queryKey,
        queryFn: _makeDictionaryQueryFn(options),
      });
    },
  });
}
