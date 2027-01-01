import type { ILogger } from "@avandar/logger";
import type {
  AnyFunctionWithSignature,
  EmptyObject,
  FiltersByColumn,
  Intention,
  UnknownObject,
} from "@avandar/utils";
import type { ModelCrudParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import type { ServiceClient } from "@clients/ServiceClient/ServiceClient.types.ts";

/**
 * A client with only functions that have a single parameter and
 * that return a Promise.
 */
export type ClientReturningOnlyPromises = Record<
  string,
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Matches every one-argument async function; parameters are contravariant */
  AnyFunctionWithSignature<[any], Promise<any>>
>;

/** Public type for model crud page. */
export type ModelCrudPage<ModelRead> = {
  /** The rows in the page */
  rows: ModelRead[];

  /**
   * The total number of rows in the data store (for the query that
   * generated this page)
   */
  totalRows: number;

  /**
   * The total number of pages in the data store (for the query that
   * generated this page)
   */
  totalPages: number;

  /** The next page number, or undefined if there is no next page */
  nextPage: number | undefined;

  /** The previous page number, or undefined if there is no previous page */
  prevPage: number | undefined;
};

/** Inputs accepted by upsert. */
export type UpsertOptions = {
  /** Whether to upsert the model if it already exists */
  upsert?: boolean;

  /**
   * The options to use for conflict resolution in an upsert.
   * This is only used if `upsert` is true.
   */
  onConflict?: {
    /**
     * The column names to check that determine if a row is a duplicate.
     * In Supabase and Postgres, these columns are required to have
     * UNIQUE constraints.
     */
    columnNames: string[];

    /**
     * What to do if a conflict is found on `conflictNames`. If
     * true, the duplicate row is ignored. If false, duplicate rows
     * are merged with existing rows (an Update operation).
     */
    ignoreDuplicates: boolean;
  };
};

/** A scalar or compound key accepted by a generic CRUD client. */
export type ModelPrimaryKeyType =
  | string
  | number
  | ReadonlyArray<string | number>;

/** Public type for crud model spec. */
export type CrudModelSpec = {
  /** The name of the model */
  modelName: string;

  /**
   * The type of the primary key field in a frontend model.
   * This refers to the actual _type_ of the primary key
   * (e.g. a UUID), not the key name.
   */
  modelPrimaryKeyType: ModelPrimaryKeyType;

  /** The type returned when doing a DB `get` (Read) operation */
  DBRead: UnknownObject;

  /** The type expected when doing a DB `insert` (Create) operation */
  DBInsert: UnknownObject;

  /** The type expected when doing a DB `update` operation */
  DBUpdate: UnknownObject;

  /** The frontend model type returned from a DB `get` (Read) operation */
  Read: UnknownObject;

  /** The frontend model type expected when inserting (creating) a new model */
  Insert: UnknownObject;

  /** The frontend model type expected when updating an existing model */
  Update: UnknownObject;
};

/** What `ModelCrudFunctions.insert` takes. */
type ModelCrudInsertParams<M extends CrudModelSpec> = {
  data: M["DBInsert"];
  /** See `BaseModelCrudClient.insert`. */
  intention?: Intention;
  logger: ILogger;
};

/** The CRUD functions that every data store has in the same form. */
type CommonModelCrudFunctions<M extends CrudModelSpec> = {
  // `Get` queries
  getById: (params: {
    id: M["modelPrimaryKeyType"] | null | undefined;
    logger: ILogger;
  }) => Promise<M["DBRead"] | undefined>;
  getCount: (params: {
    where?: FiltersByColumn<M["DBRead"]>;
    logger: ILogger;
  }) => Promise<number | null>;
  getPage: (params: {
    where?: FiltersByColumn<M["DBRead"]>;
    orderBy?: ReadonlyArray<{
      column: keyof M["DBRead"] & string;
      direction: "asc" | "desc";
    }>;
    pageSize: number;
    pageNum: number;
    logger: ILogger;
  }) => Promise<Array<M["DBRead"]>>;

  // Mutations
  bulkInsert: (
    params: UpsertOptions & {
      data: ReadonlyArray<M["DBInsert"]>;
      logger: ILogger;
    },
  ) => Promise<Array<M["DBRead"]>>;
};

/** The CRUD functions of every data store that do not change a stored row. */
export type SharedModelCrudFunctions<M extends CrudModelSpec> =
  CommonModelCrudFunctions<M> & {
    insert: (params: ModelCrudInsertParams<M>) => Promise<M["DBRead"]>;
  };

/**
 * The CRUD functions of a data store that other people can change too. An
 * update and a delete name the row that the person saw, with all its columns,
 * so that a change by somebody else can be noticed.
 */
export type ModelCrudFunctions<M extends CrudModelSpec> =
  SharedModelCrudFunctions<M> & {
    update: (params: {
      from: M["DBRead"];
      data: M["DBUpdate"];
      onlyIfUnchanged?: boolean;
      logger: ILogger;
    }) => Promise<M["DBRead"]>;
    delete: (params: {
      from: M["DBRead"];
      onlyIfUnchanged?: boolean;
      logger: ILogger;
    }) => Promise<void>;
    bulkDelete: (params: {
      from: ReadonlyArray<M["DBRead"]>;
      logger: ILogger;
    }) => Promise<void>;
  };

/**
 * The CRUD functions of a data store that only this computer changes. The key
 * is enough to name a row there.
 */
export type LocalModelCrudFunctions<M extends CrudModelSpec> =
  CommonModelCrudFunctions<M> & {
    insert: (
      params: UpsertOptions & ModelCrudInsertParams<M>,
    ) => Promise<M["DBRead"]>;
    update: (params: {
      id: M["modelPrimaryKeyType"];
      data: M["DBUpdate"];
      logger: ILogger;
    }) => Promise<M["DBRead"]>;
    delete: (params: {
      id: M["modelPrimaryKeyType"];
      logger: ILogger;
    }) => Promise<void>;
    bulkDelete: (params: {
      ids: ReadonlyArray<M["modelPrimaryKeyType"]>;
      logger: ILogger;
    }) => Promise<void>;
  };

/** The members that a model's client has for every kind of data store. */
type SharedModelCrudClient<
  M extends CrudModelSpec,
  CrudFunctions extends SharedModelCrudFunctions<M>,
> = {
  /** The parsers for the model */
  parsers: ModelCrudParserRegistry<M>;

  /**
   * The CRUD functions for the model, in case we need to work directly
   * with the CRUD-level functions and types.
   */
  crudFunctions: CrudFunctions;

  /**
   * Retrieves a single model instance by its ID.
   * @param params - The parameters for the operation
   * @param params.id - The unique identifier of the model to retrieve.
   * If the `id` is nullish, the function will return undefined.
   * This is helpful to support `useQuery` hooks that may not have an id
   * yet on the first render.
   * @returns A promise resolving to the model instance or undefined
   * if not found
   */
  getById(params: {
    id: M["modelPrimaryKeyType"] | null | undefined;
  }): Promise<M["Read"] | undefined>;

  /**
   * Retrieves the total number of instances of a model.
   *
   * A `null` result on a successful query means there was no error
   * but the count could not be computed for some reason.
   *
   * @param params Optional params for the query
   * @param params.where Filters to apply.
   * @returns A promise resolving to the total number of instances
   */
  getCount(params: {
    where?: FiltersByColumn<M["DBRead"]>;
  }): Promise<number | null>;

  /**
   * Retrieves one page of instances of a model.
   *
   * @param params Optional params for the query
   * @param params.where Filters to apply. Get all instances that pass the
   * filters.
   * @param params.orderBy Columns to order by, applied before the page
   * window. When omitted the page is unordered.
   * @param params.pageSize The number of instances to return per page.
   * @param params.pageNum The page number to return.
   *
   * @returns A promise resolving to a page of model instances
   */
  getPage(params: {
    where?: FiltersByColumn<M["DBRead"]>;
    orderBy?: ReadonlyArray<{
      column: keyof M["DBRead"] & string;
      direction: "asc" | "desc";
    }>;
    pageSize: number;
    pageNum: number;
  }): Promise<ModelCrudPage<M["Read"]>>;

  /**
   * Retrieves all instances of a model.
   *
   * @param params Optional params for the query
   * @param params.where Filters to apply. Get all instances that pass the
   * filters.
   *
   * @returns A promise resolving to an array of model instances
   */
  getAll(params?: {
    where?: FiltersByColumn<M["DBRead"]>;
  }): Promise<Array<M["Read"]>>;

  /**
   * Retrieves a single instance of a model.
   *
   * @param params Optional params for the query
   * @param params.where Filters to apply. If multiple instances pass the
   * filter, the first instance is returned.
   *
   * TODO(jpsyx): add a `throwIfNotFound` option to throw an error if no
   * instance is found. Allow passing an error message for that case.
   *
   * @returns A promise resolving to the model instance or undefined
   * if not found. If multiple instances pass the `where` filter, only
   * the first instance is returned.
   */
  getOne(params: {
    where?: FiltersByColumn<M["DBRead"]>;
  }): Promise<M["Read"] | undefined>;

  /**
   * Inserts multiple new model instances in the data store.
   * @param params - The parameters for the operation
   * @param params.data - An array of data objects to insert.
   * @param params.upsert - Whether to upsert the model if it already exists
   * @param params.onConflict - The options to use for conflict resolution
   * in an upsert. This is only used if `upsert` is true.
   * @param params.onConflict.columnNames - The column names to check that
   * determine if a row is a duplicate. In Supabase and Postgres, these
   * columns are required to have UNIQUE constraints.
   * @param params.onConflict.ignoreDuplicates - What to do if a conflict is
   * found on `conflictNames`. If true, the duplicate row is ignored. If
   * false, duplicate rows are merged with existing rows (an Update operation).
   *
   * A data store that accepts only so many rows at once gets them in parts, in
   * order. If one part fails, the call fails, the parts before it stay saved,
   * and the ones after it are not sent.
   *
   * @returns A promise resolving to an array of the created model instances
   */
  bulkInsert(
    params: UpsertOptions & {
      data: ReadonlyArray<M["Insert"]>;
    },
  ): Promise<Array<M["Read"]>>;
} & ServiceClient<`${M["modelName"]}Client`>;

/**
 * A base generic client for a model with CRUD operations.
 * This interface does not make any assumptions of what the backing data store
 * of the model is.
 *
 * All of these functions will have auto-generated `useQuery` and `useMutation`
 * hooks.
 */
export type BaseModelCrudClient<M extends CrudModelSpec> =
  SharedModelCrudClient<M, ModelCrudFunctions<M>> & {
    /**
     * Creates a new model instance in the data store.
     * @param params - The parameters for the operation
     * @param params.data - The data to insert for the new model instance
     * @param params.intention - The IDs of this save and of the new record,
     * from `beginIntention`. Pass the same ones to repeat an insert whose
     * answer was lost, and no second record is created. This depends on the
     * client's `crudFunctions`: ones that do not support it ignore it.
     *
     * @returns A promise resolving to the created model instance
     */
    insert(params: {
      data: M["Insert"];
      intention?: Intention;
    }): Promise<M["Read"]>;

    /**
     * Updates an existing model instance with the provided data.
     *
     * Pass the record as it was when the person began the edit, also if a
     * newer copy has arrived since. A data store that keeps replaced values
     * uses it to notice what somebody else changed in the meantime.
     *
     * @param params - The parameters for the operation
     * @param params.from - The record that the person saw. Its key names the
     * record to update.
     * @param params.data - The data to update on the model instance
     * @param params.onlyIfUnchanged - Whether to refuse the update if any
     * field of the record is different now. Throws in a client whose data
     * store cannot check that.
     * @returns A promise resolving to the updated model instance
     */
    update(params: {
      from: M["Read"];
      data: M["Update"];
      onlyIfUnchanged?: boolean;
    }): Promise<M["Read"]>;

    /**
     * Deletes a model instance from the data store.
     *
     * @param params - The parameters for the operation
     * @param params.from - The record that the person saw when they chose to
     * delete it. Its key names the record to delete.
     * @param params.onlyIfUnchanged - Whether to refuse the delete if any
     * field of the record is different now. Throws in a client whose data
     * store cannot check that.
     * @returns A promise that resolves when deletion is complete
     */
    delete(params: {
      from: M["Read"];
      onlyIfUnchanged?: boolean;
    }): Promise<void>;

    /**
     * Deletes multiple model instances from the data store.
     *
     * @param params - The parameters for the operation
     * @param params.from - The records that the person saw when they chose to
     * delete them. A data store that accepts only so many at once gets them in
     * parts, in order. If one part fails, the call fails, the records of the
     * parts before it stay deleted, and the ones after it are not sent.
     * @returns A void promise.
     */
    bulkDelete(params: { from: ReadonlyArray<M["Read"]> }): Promise<void>;
  };

/**
 * A base generic client for a model whose records exist only on this computer.
 * Nobody else can change them, so an ID is enough to update or delete one.
 */
export type BaseLocalModelCrudClient<M extends CrudModelSpec> =
  SharedModelCrudClient<M, LocalModelCrudFunctions<M>> & {
    /**
     * Creates a new model instance in the data store.
     * @param params - The parameters for the operation
     * @param params.data - The data to insert for the new model instance
     * @param params.upsert - Whether to upsert the model if it already exists
     * @param params.onConflict - The options to use for conflict resolution
     * in an upsert. This is only used if `upsert` is true.
     *
     * @returns A promise resolving to the created model instance
     */
    insert(params: UpsertOptions & { data: M["Insert"] }): Promise<M["Read"]>;

    /**
     * Updates an existing model instance with the provided data.
     * @param params - The parameters for the operation
     * @param params.id - The unique identifier of the model to update
     * @param params.data - The data to update on the model instance
     * @returns A promise resolving to the updated model instance
     */
    update(params: {
      id: M["modelPrimaryKeyType"];
      data: M["Update"];
    }): Promise<M["Read"]>;

    /**
     * Deletes a model instance from the data store.
     * @param params - The parameters for the operation
     * @param params.id - The unique identifier of the model to delete
     * @returns A promise that resolves when deletion is complete
     */
    delete(params: { id: M["modelPrimaryKeyType"] }): Promise<void>;

    /**
     * Deletes multiple model instances from the data store.
     * @param params - The parameters for the operation
     * @param params.ids - An array of IDs of the models to delete
     * @returns A void promise.
     */
    bulkDelete(params: {
      ids: ReadonlyArray<M["modelPrimaryKeyType"]>;
    }): Promise<void>;
  };

/** Public type for model crud client. */
export type ModelCrudClient<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
> = BaseModelCrudClient<M> & ExtendedQueriesClient & ExtendedMutationsClient;

/** The client of a model whose records exist only on this computer. */
export type LocalModelCrudClient<
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
> = BaseLocalModelCrudClient<M> &
  ExtendedQueriesClient &
  ExtendedMutationsClient;
