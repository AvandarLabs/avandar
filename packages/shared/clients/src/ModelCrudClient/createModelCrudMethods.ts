import { makeObjectFromEntries } from "@avandar/utils";
import type { ILogger } from "@avandar/logger";
import type { Intention, UnknownObject } from "@avandar/utils";
import type { ModelCrudParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import type {
  BaseLocalModelCrudClient,
  BaseModelCrudClient,
  CrudModelSpec,
  UpsertOptions,
} from "@clients/ModelCrudClient/ModelCrudClient.types.ts";
import type {
  LocalModelCrudFunctions,
  ModelCrudFunctions,
  SharedModelCrudFunctions,
} from "@clients/ModelCrudClient/ModelCrudFunctions.types.ts";

/** Runtime dependencies shared by all CRUD methods built for a model client. */
export type ModelCrudMethodContext<
  M extends CrudModelSpec,
  CrudFunctions extends SharedModelCrudFunctions<M> =
    SharedModelCrudFunctions<M>,
> = {
  modelName: M["modelName"];
  defaultGetAllBatchSize: number;
  parsers: ModelCrudParserRegistry<M>;
  crudFunctions: CrudFunctions;
  baseLogger: ILogger;
};

async function _insert<M extends CrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params: UpsertOptions & { data: M["Insert"]; intention?: Intention };
}): Promise<M["Read"]> {
  const logger = ctx.baseLogger.appendName("insert");
  logger.log("Calling `insert` with params", params);
  // Only the client of a local data store offers the upsert options.
  const { data, ...insertOptions } = params;
  const dbDataToInsert = ctx.parsers.fromModelInsertToDBInsert(data);
  logger.log(`Sending ${ctx.modelName} DBInsert to database`, dbDataToInsert);
  const insertedData = await ctx.crudFunctions.insert({
    data: dbDataToInsert,
    logger,
    ...insertOptions,
  });
  logger.log(`Received ${ctx.modelName} DBRead`, insertedData);
  const insertedModel = ctx.parsers.fromDBReadToModelRead(insertedData);
  logger.log(`Parsed ${ctx.modelName}Read`, insertedModel);
  return insertedModel;
}

async function _bulkInsert<M extends CrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params: UpsertOptions & { data: ReadonlyArray<M["Insert"]> };
}): Promise<Array<M["Read"]>> {
  const logger = ctx.baseLogger.appendName("bulkInsert");
  logger.log("Calling `bulkInsert` with params", params);
  const { data, ...upsertOptions } = params;
  const dbDataToInsert = data.map(ctx.parsers.fromModelInsertToDBInsert);
  logger.log(
    `Sending ${ctx.modelName} DBInsert list to database`,
    dbDataToInsert,
  );
  const insertedData = await ctx.crudFunctions.bulkInsert({
    data: dbDataToInsert,
    logger,
    ...upsertOptions,
  });
  logger.log(`Received ${ctx.modelName} DBRead list`, insertedData);
  const insertedModels = insertedData.map(ctx.parsers.fromDBReadToModelRead);
  logger.log(
    `Parsed ${ctx.modelName}Read list (count: ${insertedModels.length})`,
  );
  return insertedModels;
}

/**
 * Returns the stored row of a record as the person saw it. A record leaves out
 * the fields that are empty, and so does a JSON copy of it. They are null here,
 * as they are in the data store.
 */
function _makeSeenRow<M extends CrudModelSpec>({
  ctx,
  record,
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  record: UnknownObject;
}): M["DBRead"] {
  const values: UnknownObject = ctx.parsers.fromModelUpdateToDBUpdate(
    record as M["Update"],
  );
  return makeObjectFromEntries(
    ctx.parsers.dbKeys.map((column: string) => {
      return [column, values[column] ?? null] as const;
    }),
  ) as M["DBRead"];
}

/** Sends an update to the data store, and parses the row that it returns. */
async function _runUpdate<M extends CrudModelSpec>({
  ctx,
  params,
  sendUpdate,
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params: { data: M["Update"] };
  sendUpdate: (options: {
    data: M["DBUpdate"];
    logger: ILogger;
  }) => Promise<M["DBRead"]>;
}): Promise<M["Read"]> {
  const logger = ctx.baseLogger.appendName("update");
  logger.log("Calling `update` with params", params);
  const dbDataToUpdate = ctx.parsers.fromModelUpdateToDBUpdate(params.data);
  logger.log(`Sending ${ctx.modelName} DBUpdate to database`, dbDataToUpdate);
  const updatedData = await sendUpdate({ data: dbDataToUpdate, logger });
  logger.log(`Received ${ctx.modelName} DBRead`, updatedData);
  const updatedModel = ctx.parsers.fromDBReadToModelRead(updatedData);
  logger.log(`Parsed ${ctx.modelName}Read`, updatedModel);
  return updatedModel;
}

async function _runDelete<M extends CrudModelSpec>({
  ctx,
  name,
  params,
  sendDelete,
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  name: "delete" | "bulkDelete";
  params: object;
  sendDelete: (logger: ILogger) => Promise<void>;
}): Promise<void> {
  const logger = ctx.baseLogger.appendName(name);
  logger.log(`Calling \`${name}\` with params`, params);
  await sendDelete(logger);
  logger.log(`Finished \`${name}\``);
}

type ModelCrudInsertMethods<M extends CrudModelSpec> = {
  insert: (
    params: UpsertOptions & { data: M["Insert"]; intention?: Intention },
  ) => Promise<M["Read"]>;
  bulkInsert: (
    params: UpsertOptions & { data: ReadonlyArray<M["Insert"]> },
  ) => Promise<Array<M["Read"]>>;
};

type ModelCrudChangeMethods<M extends CrudModelSpec> = Pick<
  BaseModelCrudClient<M>,
  "update" | "delete" | "bulkDelete"
>;

type LocalModelCrudChangeMethods<M extends CrudModelSpec> = Pick<
  BaseLocalModelCrudClient<M>,
  "update" | "delete" | "bulkDelete"
>;

/** Builds the methods that add records to the data store of a model client. */
export function createModelCrudInsertMethods<M extends CrudModelSpec>(
  ctx: Readonly<ModelCrudMethodContext<M>>,
): ModelCrudInsertMethods<M> {
  return {
    insert: (params) => {
      return _insert({ ctx, params });
    },
    bulkInsert: (params) => {
      return _bulkInsert({ ctx, params });
    },
  };
}

/** Deletes the record that the person saw. */
async function _deleteSeenRow<M extends CrudModelSpec>({
  ctx,
  params,
}: Readonly<{
  ctx: Readonly<ModelCrudMethodContext<M, ModelCrudFunctions<M>>>;
  params: Parameters<ModelCrudChangeMethods<M>["delete"]>[0];
}>): Promise<void> {
  const from = _makeSeenRow<M>({ ctx, record: params.from });
  return _runDelete<M>({
    ctx,
    name: "delete",
    params,
    sendDelete: (logger) => {
      return ctx.crudFunctions.delete({
        from,
        onlyIfUnchanged: params.onlyIfUnchanged,
        logger,
      });
    },
  });
}

/** Deletes the records that the person saw. */
async function _bulkDeleteSeenRows<M extends CrudModelSpec>({
  ctx,
  params,
}: Readonly<{
  ctx: Readonly<ModelCrudMethodContext<M, ModelCrudFunctions<M>>>;
  params: Parameters<ModelCrudChangeMethods<M>["bulkDelete"]>[0];
}>): Promise<void> {
  const from = params.from.map((record) => {
    return _makeSeenRow<M>({ ctx, record });
  });
  return _runDelete<M>({
    ctx,
    name: "bulkDelete",
    params,
    sendDelete: (logger) => {
      return ctx.crudFunctions.bulkDelete({ from, logger });
    },
  });
}

/**
 * Builds the methods that change and delete records for
 * `createModelCrudClient`. They pass on the whole row that the person saw.
 */
export function createModelCrudChangeMethods<M extends CrudModelSpec>(
  ctx: Readonly<ModelCrudMethodContext<M, ModelCrudFunctions<M>>>,
): ModelCrudChangeMethods<M> {
  return {
    update: async (params) => {
      const from = _makeSeenRow<M>({ ctx, record: params.from });
      return _runUpdate<M>({
        ctx,
        params,
        sendUpdate: (options) => {
          return ctx.crudFunctions.update({
            from,
            onlyIfUnchanged: params.onlyIfUnchanged,
            ...options,
          });
        },
      });
    },
    delete: async (params) => {
      return _deleteSeenRow<M>({ ctx, params });
    },
    bulkDelete: async (params) => {
      return _bulkDeleteSeenRows<M>({ ctx, params });
    },
  };
}

/**
 * Builds the methods that change and delete records for
 * `createLocalModelCrudClient`, where an ID names the record.
 */
export function createLocalModelCrudChangeMethods<M extends CrudModelSpec>(
  ctx: Readonly<ModelCrudMethodContext<M, LocalModelCrudFunctions<M>>>,
): LocalModelCrudChangeMethods<M> {
  return {
    update: (params) => {
      return _runUpdate<M>({
        ctx,
        params,
        sendUpdate: (options) => {
          return ctx.crudFunctions.update({ id: params.id, ...options });
        },
      });
    },
    delete: (params) => {
      return _runDelete<M>({
        ctx,
        name: "delete",
        params,
        sendDelete: (logger) => {
          return ctx.crudFunctions.delete({ id: params.id, logger });
        },
      });
    },
    bulkDelete: (params) => {
      return _runDelete<M>({
        ctx,
        name: "bulkDelete",
        params,
        sendDelete: (logger) => {
          return ctx.crudFunctions.bulkDelete({ ids: params.ids, logger });
        },
      });
    },
  };
}
