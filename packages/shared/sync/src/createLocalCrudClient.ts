import { createLocalModelCrudClient } from "@avandar/clients";
import {
  applyFiltersToRows,
  isNullish,
  promiseMapSequential,
} from "@avandar/utils";
import { createLocalQueue } from "@sync/src/createLocalQueue.ts";
import {
  clearRows,
  insertRow,
  listRows,
  readRow,
  removeRow,
  updateRow,
} from "@sync/src/localRowChangeHelpers.ts";
import { LocalStoreError } from "@sync/src/LocalStoreError.ts";
import type {
  ClientReturningOnlyPromises,
  CrudModelSpec,
  LocalModelCrudClient,
  ModelCrudParserRegistry,
} from "@avandar/clients";
import type { FiltersByColumn } from "@avandar/utils";
import type { LocalContext, LocalRow } from "@sync/src/localRowFileHelpers.ts";
import type { LocalStore } from "@sync/src/LocalStore.types.ts";
import type { EmptyObject } from "type-fest";

type LocalColumn<M extends CrudModelSpec> = Extract<keyof M["DBRead"], string>;

type LocalClientLogger = Parameters<
  LocalModelCrudClient<CrudModelSpec>["crudFunctions"]["getById"]
>[0]["logger"];

/**
 * A model's own records in the signed-in person's scope, as database rows.
 * Passed to the `queries` and `mutations` of a `LocalSpec`, which apply the
 * model's parsers themselves.
 */
export type LocalRecords<M extends CrudModelSpec> = {
  /** Returns who a new record belongs to. Throws when nobody is signed in. */
  getPerson: () => string;
  /** Returns one row, or undefined when the person has no such record. */
  read: (id: M["modelPrimaryKeyType"]) => Promise<M["DBRead"] | undefined>;
  /** Returns the person's rows, in one workspace or in all of them. */
  list: (
    options?: Readonly<{ workspace?: string }>,
  ) => Promise<Array<M["DBRead"]>>;
  /** Adds one row, or replaces all columns of the row with its key. */
  write: (row: M["DBInsert"]) => Promise<void>;
  /**
   * Changes the given columns of one row and returns it. Returns undefined,
   * and changes nothing, when the person has no such record. Refuses to move
   * a row to another workspace. Bytes that the change keeps are undefined in
   * the returned row if they cannot be read.
   */
  update: (
    options: Readonly<{ id: M["modelPrimaryKeyType"]; data: M["DBUpdate"] }>,
  ) => Promise<M["DBRead"] | undefined>;
  /** Deletes one row. */
  remove: (id: M["modelPrimaryKeyType"]) => Promise<void>;
  /** Deletes all of the person's rows, in every workspace. */
  clear: () => Promise<void>;
};

type LocalExtensionConfig<M extends CrudModelSpec> = {
  logger: LocalClientLogger;
  records: LocalRecords<M>;
};

/** Describes one model to `createLocalCrudClient`. */
export type LocalSpec<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
> = {
  modelName: M["modelName"];
  parsers: ModelCrudParserRegistry<M>;
  /** The column that identifies a row. */
  key: LocalColumn<M>;
  /** The column that names the person a row belongs to. */
  personColumn: LocalColumn<M>;
  /** The column that names the workspace a row belongs to, if any. */
  workspaceColumn?: LocalColumn<M>;
  /** The columns that hold bytes. A store may keep file IDs in their place. */
  byteFields?: ReadonlyArray<LocalColumn<M>>;
  /** The client's own queries. */
  queries?: (config: LocalExtensionConfig<M>) => ExtendedQueriesClient;
  /** The client's own mutations. */
  mutations?: (config: LocalExtensionConfig<M>) => ExtendedMutationsClient;
};

/** A CRUD client whose records stay on this computer. */
export type LocalCrud<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
> = LocalModelCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient>;

function _createLocalRecords<M extends CrudModelSpec>(
  context: Readonly<LocalContext>,
): LocalRecords<M> {
  return {
    getPerson: () => {
      const { person } = context.store.owner;
      if (person === undefined) {
        throw new LocalStoreError({
          code: "no_person",
          message: `Nobody is signed in to own this ${context.modelName} record.`,
        });
      }
      return person;
    },
    read: (id) => {
      return readRow({ context, id }) as Promise<M["DBRead"] | undefined>;
    },
    list: ({ workspace } = {}) => {
      return listRows({ context, workspace }) as Promise<Array<M["DBRead"]>>;
    },
    write: async (row) => {
      await insertRow(context, { row, upsert: true });
    },
    update: ({ id, data }) => {
      return updateRow(context, { id, changes: data }) as Promise<
        M["DBRead"] | undefined
      >;
    },
    remove: (id) => {
      return removeRow({ context, id });
    },
    clear: () => {
      return clearRows(context);
    },
  };
}

type LocalCrudFunctions<M extends CrudModelSpec> =
  LocalModelCrudClient<M>["crudFunctions"];

type LocalOrder = ReadonlyArray<{
  column: string;
  direction: "asc" | "desc";
}>;

async function _listMatchingRows<M extends CrudModelSpec>(
  options: Readonly<{
    context: Readonly<LocalContext>;
    where: FiltersByColumn<M["DBRead"]> | undefined;
  }>,
): Promise<Array<M["DBRead"]>> {
  const { context, where } = options;
  const workspace = context.workspaceColumn
    ? (where as FiltersByColumn<LocalRow> | undefined)?.[
        context.workspaceColumn
      ]?.eq
    : undefined;
  const rows = (await listRows({
    context,
    workspace: typeof workspace === "string" ? workspace : undefined,
  })) as Array<M["DBRead"]>;
  return where ? applyFiltersToRows(rows, where) : rows;
}

function _compareRows(options: {
  left: Readonly<LocalRow>;
  right: Readonly<LocalRow>;
  orderBy: LocalOrder;
}): number {
  const { left, right, orderBy } = options;
  const difference = orderBy
    .map(({ column, direction }) => {
      const [first, second] = [left[column], right[column]] as [string, string];
      const order = first < second ? -1 : first > second ? 1 : 0;
      return direction === "desc" ? -order : order;
    })
    .find((order) => {
      return order !== 0;
    });
  return difference ?? 0;
}

function _createReadFunctions<M extends CrudModelSpec>(
  context: Readonly<LocalContext>,
): Pick<LocalCrudFunctions<M>, "getById" | "getCount" | "getPage"> {
  return {
    getById: async ({ id }) => {
      return isNullish(id)
        ? undefined
        : (readRow({ context, id }) as Promise<M["DBRead"] | undefined>);
    },
    getCount: async ({ where }) => {
      return (await _listMatchingRows<M>({ context, where })).length;
    },
    getPage: async ({ where, orderBy = [], pageSize, pageNum }) => {
      const rows = await _listMatchingRows<M>({ context, where });
      const start = pageNum * pageSize;
      return rows
        .sort((left, right) => {
          return _compareRows({ left, right, orderBy });
        })
        .slice(start, start + pageSize);
    },
  };
}

function _createWriteFunctions<M extends CrudModelSpec>(
  context: Readonly<LocalContext>,
): Omit<LocalCrudFunctions<M>, "getById" | "getCount" | "getPage"> {
  return {
    insert: ({ data, upsert, onConflict }) => {
      return insertRow(context, {
        row: data,
        upsert,
        onConflict,
      }) as Promise<M["DBRead"]>;
    },
    bulkInsert: ({ data, upsert, onConflict }) => {
      return promiseMapSequential(data, (row) => {
        return insertRow(context, {
          row,
          upsert,
          onConflict,
        }) as Promise<M["DBRead"]>;
      });
    },
    update: async ({ id, data }) => {
      const row = await updateRow(context, { id, changes: data });
      if (!row) {
        throw new Error(`Could not find the ${context.modelName} to update.`);
      }
      return row as M["DBRead"];
    },
    delete: ({ id }) => {
      return removeRow({ context, id });
    },
    bulkDelete: async ({ ids }) => {
      await promiseMapSequential(ids, (id) => {
        return removeRow({ context, id });
      });
    },
  };
}

/**
 * Creates a CRUD client for a model whose records stay on this computer, for
 * example a privacy log. It has the methods of every other model client, but
 * an ID names the record to change, because nobody else can change it. It has
 * no sync host, so nothing it writes can enter the sync queue.
 *
 * The store decides whose records are visible. Changes to one record run in
 * the order in which they were requested, and each is one step for every
 * other tab or window.
 */
export function createLocalCrudClient<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
>(
  spec: Readonly<LocalSpec<M, ExtendedQueriesClient, ExtendedMutationsClient>>,
  store: LocalStore,
): LocalCrud<M, ExtendedQueriesClient, ExtendedMutationsClient> {
  const { modelName, parsers, queries, mutations } = spec;
  const context: LocalContext = {
    modelName,
    key: spec.key,
    personColumn: spec.personColumn,
    workspaceColumn: spec.workspaceColumn,
    byteFields: spec.byteFields ?? [],
    store,
    queue: createLocalQueue(),
  };
  const records = _createLocalRecords<M>(context);
  return createLocalModelCrudClient<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient
  >({
    modelName,
    parsers,
    crudFunctions: {
      ..._createReadFunctions<M>(context),
      ..._createWriteFunctions<M>(context),
    },
    additionalQueries: queries
      ? ({ clientLogger }) => {
          return queries({ logger: clientLogger, records });
        }
      : undefined,
    additionalMutations: mutations
      ? ({ clientLogger }) => {
          return mutations({ logger: clientLogger, records });
        }
      : undefined,
  });
}
