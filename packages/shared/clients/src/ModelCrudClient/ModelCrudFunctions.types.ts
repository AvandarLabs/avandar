import type { ILogger } from "@avandar/logger";
import type { FiltersByColumn, Intention } from "@avandar/utils";
import type {
  CrudModelSpec,
  UpsertOptions,
} from "@clients/ModelCrudClient/ModelCrudClient.types.ts";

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
