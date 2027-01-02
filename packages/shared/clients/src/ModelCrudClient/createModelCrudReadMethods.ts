import { omit } from "@avandar/utils";
import type { ILogger } from "@avandar/logger";
import type { FiltersByColumn } from "@avandar/utils";
import type { ModelCrudMethodContext } from "@clients/ModelCrudClient/createModelCrudMethods.ts";
import type {
  CrudModelSpec,
  ModelCrudPage,
} from "@clients/ModelCrudClient/ModelCrudClient.types.ts";

type FetchPageParams<M extends CrudModelSpec> = {
  where: FiltersByColumn<M["DBRead"]> | undefined;
  orderBy?: ReadonlyArray<{
    column: keyof M["DBRead"] & string;
    direction: "asc" | "desc";
  }>;
  pageSize: number;
  pageNum: number;
  logger: ILogger;
  totalRows: number | undefined;
};

async function _getTotalRowCount<M extends CrudModelSpec>({
  ctx,
  params,
  pageRowCount,
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params: FetchPageParams<M>;
  pageRowCount: number;
}): Promise<number> {
  if (params.totalRows !== undefined) {
    return params.totalRows;
  }
  if (params.pageNum === 0 && pageRowCount < params.pageSize) {
    // First page has fewer rows than requested, so no separate getCount needed.
    return pageRowCount;
  }
  return (
    (await ctx.crudFunctions.getCount({
      where: params.where,
      logger: params.logger,
    })) ?? 0
  );
}

async function _fetchPage<M extends CrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params: FetchPageParams<M>;
}): Promise<ModelCrudPage<M["Read"]>> {
  const { pageNum, pageSize, logger } = params;
  logger.log("Calling `getPage` with params", omit(params, "logger"));
  const pageRows = await ctx.crudFunctions.getPage(params);
  logger.log(
    `Received ${ctx.modelName} DBRead page[${pageNum}] from database. Row count: ${pageRows.length}`,
  );
  const totalRows = await _getTotalRowCount({
    ctx,
    params,
    pageRowCount: pageRows.length,
  });
  // Special case for 0 rows: we still report 1 page.
  const totalPages = totalRows === 0 ? 1 : Math.ceil(totalRows / pageSize);
  const nextPage = pageNum + 1 === totalPages ? undefined : pageNum + 1;
  const prevPage = pageNum === 0 ? undefined : pageNum - 1;
  const pageModels = pageRows.map((row) => {
    return ctx.parsers.fromDBReadToModelRead(row);
  });
  logger.log(
    `Parsed page [${pageNum}] of ${ctx.modelName}Read (count: ${pageRows.length})`,
  );
  return { rows: pageModels, nextPage, prevPage, totalRows, totalPages };
}

async function _getById<M extends CrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params: { id: M["modelPrimaryKeyType"] | null | undefined };
}): Promise<M["Read"] | undefined> {
  const logger = ctx.baseLogger.appendName("getById");
  logger.log("Calling `getById` with params", params);
  const dbRow = await ctx.crudFunctions.getById({ id: params.id, logger });
  logger.log(`Received ${ctx.modelName} DBRead`, dbRow);
  if (!dbRow) {
    return undefined;
  }
  const model = ctx.parsers.fromDBReadToModelRead(dbRow);
  logger.log(`Parsed ${ctx.modelName}Read`, model);
  return model;
}

async function _getAll<M extends CrudModelSpec>({
  ctx,
  params = {},
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params?: { where?: FiltersByColumn<M["DBRead"]>; batchSize?: number };
}): Promise<Array<M["Read"]>> {
  const logger = ctx.baseLogger.appendName("getAll");
  logger.log("Calling `getAll` with params", params);
  const { where, batchSize = ctx.defaultGetAllBatchSize } = params;
  const firstPage = await _fetchPage({
    ctx,
    params: {
      where,
      pageSize: batchSize,
      pageNum: 0,
      logger,
      totalRows: undefined,
    },
  });
  let nextPage = firstPage.nextPage;
  const allRows = firstPage.rows;
  while (nextPage !== undefined) {
    const newPage = await _fetchPage({
      ctx,
      params: {
        where,
        pageSize: batchSize,
        pageNum: nextPage,
        totalRows: firstPage.totalRows,
        logger,
      },
    });
    allRows.push(...newPage.rows);
    nextPage = newPage.nextPage;
  }
  logger.log(`Received all ${ctx.modelName}Read (count: ${allRows.length})`);
  return allRows;
}

async function _getCount<M extends CrudModelSpec>({
  ctx,
  params = {},
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params?: { where?: FiltersByColumn<M["DBRead"]> };
}): Promise<number | null> {
  const logger = ctx.baseLogger.appendName("getCount");
  logger.log("Calling `getCount` with params", params);
  const count = await ctx.crudFunctions.getCount({
    where: params.where,
    logger,
  });
  logger.log(`${ctx.modelName} count`, count);
  return count;
}

async function _getOne<M extends CrudModelSpec>({
  ctx,
  params = {},
}: {
  ctx: Readonly<ModelCrudMethodContext<M>>;
  params?: { where?: FiltersByColumn<M["DBRead"]> };
}): Promise<M["Read"] | undefined> {
  const logger = ctx.baseLogger.appendName("getOne");
  logger.log("Calling `getOne` with params", params);
  const page = await _fetchPage({
    ctx,
    params: {
      where: params.where,
      pageSize: 1,
      pageNum: 0,
      logger,
      totalRows: 1,
    },
  });
  const model = page.rows[0];
  logger.log(`Received ${ctx.modelName} Read`, model);
  return model;
}

type ModelCrudReadMethods<M extends CrudModelSpec> = {
  getById: (params: {
    id: M["modelPrimaryKeyType"] | null | undefined;
  }) => Promise<M["Read"] | undefined>;
  getCount: (params?: {
    where?: FiltersByColumn<M["DBRead"]>;
  }) => Promise<number | null>;
  getPage: (params: {
    where?: FiltersByColumn<M["DBRead"]>;
    orderBy?: ReadonlyArray<{
      column: keyof M["DBRead"] & string;
      direction: "asc" | "desc";
    }>;
    pageSize: number;
    pageNum: number;
  }) => Promise<ModelCrudPage<M["Read"]>>;
  getAll: (params?: {
    where?: FiltersByColumn<M["DBRead"]>;
    batchSize?: number;
  }) => Promise<Array<M["Read"]>>;
  getOne: (params?: {
    where?: FiltersByColumn<M["DBRead"]>;
  }) => Promise<M["Read"] | undefined>;
};

/**
 * Builds the read CRUD methods (`getById`, `getCount`, `getPage`, `getAll`,
 * `getOne`) for `createModelCrudClient` and `createLocalModelCrudClient`.
 */
export function createModelCrudReadMethods<M extends CrudModelSpec>(
  ctx: Readonly<ModelCrudMethodContext<M>>,
): ModelCrudReadMethods<M> {
  return {
    getById: (params) => {
      return _getById({ ctx, params });
    },
    getCount: (params) => {
      return _getCount({ ctx, params });
    },
    getPage: (params) => {
      const logger = ctx.baseLogger.appendName("getPage");
      const { where, pageNum = 0, pageSize } = params;
      return _fetchPage({
        ctx,
        params: {
          pageNum,
          pageSize,
          where,
          orderBy: params.orderBy,
          logger,
          totalRows: undefined,
        },
      });
    },
    getAll: (params) => {
      return _getAll({ ctx, params });
    },
    getOne: (params) => {
      return _getOne({ ctx, params });
    },
  };
}
