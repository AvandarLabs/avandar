import { assertIsDefined, objectEntries } from "@avandar/utils";
import { getKeyOfSeenRow } from "@clients/ModelCrudClient/getKeyOfSeenRow.ts";
import { match } from "ts-pattern";
import type { ILogger } from "@avandar/logger";
import type {
  FilterOperator,
  FilterOperatorRecord,
  FiltersByColumn,
} from "@avandar/utils";
import type {
  ModelCrudFunctions,
  UpsertOptions,
} from "@clients/ModelCrudClient/ModelCrudClient.types.ts";
import type { RegisteredSupabaseDatabase } from "@clients/Register.types.ts";
import type { AnySupabaseCrudModelSpec } from "@clients/SupabaseCrudClient/SupabaseCrudClient.types.ts";
import type { PostgrestFilterBuilder } from "@supabase/postgrest-js";
import type { SupabaseClient } from "@supabase/supabase-js";

/** The maximum page size configured in Supabase */
const MAXIMUM_PAGE_SIZE = 1000;

/* oxlint-disable typescript/no-explicit-any --
   A filter builder for any table, whose type arguments vary by table */
type AnySupabaseFilterableQuery = PostgrestFilterBuilder<
  any,
  any,
  any,
  any[],
  any,
  any,
  any
>;
/* oxlint-enable typescript/no-explicit-any */

/** Context shared across Supabase CRUD function builders. */
export type SupabaseCrudContext<M extends AnySupabaseCrudModelSpec> = {
  tableName: M["tableName"];
  dbTablePrimaryKey: M["dbTablePrimaryKey"];
  dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
};

function _applyFiltersToSupabaseQuery<
  M extends AnySupabaseCrudModelSpec,
  Query extends AnySupabaseFilterableQuery,
>({
  query,
  filters,
}: {
  query: Query;
  filters: FiltersByColumn<M["DBRead"]>;
}): Query {
  let newQuery = query;
  // Widen to a plain column-keyed record before iterating because
  // `keyof M["DBRead"]` is `never` when registered tables share no column.
  const filtersByColumnName: Partial<
    Record<string, FilterOperatorRecord<unknown>>
  > = filters;
  objectEntries(filtersByColumnName).forEach(([column, filter]) => {
    if (!filter) {
      return;
    }
    objectEntries(filter).forEach(([operator, value]) => {
      match(operator as FilterOperator)
        .with("eq", () => {
          newQuery = query.eq(String(column), value);
        })
        .with("in", () => {
          /* oxlint-disable-next-line typescript/no-explicit-any --
             Postgrest's `in` needs an array, and filter values are `unknown` */
          newQuery = query.in(String(column), value as any);
        })
        .with("is", () => {
          newQuery = query.is(String(column), null);
        })
        .exhaustive();
    });
  });
  return newQuery;
}

type SupabaseGetPageParams<M extends AnySupabaseCrudModelSpec> = {
  where?: FiltersByColumn<M["DBRead"]>;
  orderBy?: ReadonlyArray<{
    column: keyof M["DBRead"] & string;
    direction: "asc" | "desc";
  }>;
  pageSize: number;
  pageNum: number;
  logger: ILogger;
};

async function _supabaseGetPage<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SupabaseCrudContext<M>>;
  params: SupabaseGetPageParams<M>;
}): Promise<Array<M["DBRead"]>> {
  const { where, pageSize, pageNum, logger } = params;
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The table is named at runtime, so the builder's Postgrest row and filter
     types cannot be related to AnySupabaseFilterableQuery's any-typed form. */
  let query = ctx.dbClient
    .from(ctx.tableName)
    .select("*") as unknown as AnySupabaseFilterableQuery;
  if (where) {
    query = _applyFiltersToSupabaseQuery<M, AnySupabaseFilterableQuery>({
      query,
      filters: where,
    });
  }
  (params.orderBy ?? []).forEach((order) => {
    query = query.order(String(order.column), {
      ascending: order.direction === "asc",
    });
  });
  if (pageSize > MAXIMUM_PAGE_SIZE) {
    logger.warn(
      `Page size is greater than ${MAXIMUM_PAGE_SIZE}. Supabase will only return ${MAXIMUM_PAGE_SIZE} rows.`,
    );
  }
  const startIndex = pageNum * pageSize;
  const endIndex = (pageNum + 1) * pageSize;
  const { data: dbRows } = await query
    .range(startIndex, endIndex)
    .overrideTypes<Array<M["DBRead"]>, { merge: false }>()
    .throwOnError();
  return dbRows;
}

async function _supabaseInsert<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SupabaseCrudContext<M>>;
  params: UpsertOptions & { data: M["DBInsert"]; logger: ILogger };
}): Promise<M["DBRead"]> {
  if (params.upsert) {
    assertIsDefined(
      params.onConflict,
      "`onConflict` must be defined when upserting",
    );
    const { columnNames, ignoreDuplicates } = params.onConflict;
    const { data: upsertedData } = await ctx.dbClient
      .from(ctx.tableName)
      /* oxlint-disable-next-line typescript/no-explicit-any --
         Postgrest cannot match a generic `DBInsert` to the insert type */
      .upsert(params.data as any, {
        onConflict: columnNames.join(","),
        ignoreDuplicates,
      })
      .select()
      .single<M["DBRead"]>()
      .throwOnError();
    return upsertedData;
  }
  const { data: insertedData } = await ctx.dbClient
    .from(ctx.tableName)
    /* oxlint-disable-next-line typescript/no-explicit-any --
       Postgrest cannot match a generic `DBInsert` to the insert type */
    .insert(params.data as any)
    .select()
    .single<M["DBRead"]>()
    .throwOnError();
  return insertedData;
}

async function _supabaseBulkInsert<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SupabaseCrudContext<M>>;
  params: UpsertOptions & {
    data: ReadonlyArray<M["DBInsert"]>;
    logger: ILogger;
  };
}): Promise<Array<M["DBRead"]>> {
  if (params.upsert) {
    assertIsDefined(
      params.onConflict,
      "`onConflict` must be defined when upserting",
    );
    const { columnNames, ignoreDuplicates } = params.onConflict;
    const { data: upsertedRows } = await ctx.dbClient
      .from(ctx.tableName)
      /* oxlint-disable-next-line typescript/no-explicit-any --
         Postgrest cannot match a generic `DBInsert` to the insert type */
      .upsert(params.data as any, {
        onConflict: columnNames.join(","),
        ignoreDuplicates,
      })
      .select()
      .overrideTypes<Array<M["DBRead"]>, { merge: false }>()
      .throwOnError();
    return upsertedRows;
  }
  const { data: insertedRows } = await ctx.dbClient
    .from(ctx.tableName)
    /* oxlint-disable-next-line typescript/no-explicit-any --
       Postgrest cannot match a generic `DBInsert` to the insert type */
    .insert(params.data as any)
    .select()
    .overrideTypes<Array<M["DBRead"]>, { merge: false }>()
    .throwOnError();
  return insertedRows;
}

async function _supabaseGetById<M extends AnySupabaseCrudModelSpec>({
  ctx,
  id,
}: {
  ctx: Readonly<SupabaseCrudContext<M>>;
  id: M["modelPrimaryKeyType"] | null | undefined;
}): Promise<M["DBRead"] | undefined> {
  if (id === undefined || id === null) {
    return undefined;
  }
  const { data } = await ctx.dbClient
    .from(ctx.tableName)
    .select("*")
    .eq(ctx.dbTablePrimaryKey, id)
    .maybeSingle<M["DBRead"]>()
    .throwOnError();
  return data ?? undefined;
}

async function _supabaseGetCount<M extends AnySupabaseCrudModelSpec>({
  ctx,
  where,
}: {
  ctx: Readonly<SupabaseCrudContext<M>>;
  where: FiltersByColumn<M["DBRead"]> | undefined;
}): Promise<number | null> {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The table is named at runtime, so the builder's Postgrest row and filter
     types cannot be related to AnySupabaseFilterableQuery's any-typed form. */
  let query = ctx.dbClient.from(ctx.tableName).select("*", {
    count: "exact",
    head: true,
  }) as unknown as AnySupabaseFilterableQuery;
  if (where) {
    query = _applyFiltersToSupabaseQuery<M, AnySupabaseFilterableQuery>({
      query,
      filters: where,
    });
  }
  const { count } = await query.throwOnError();
  return count ?? null;
}

/** Returns the key of a row that a person saw, as a filter value. */
function _getKey<M extends AnySupabaseCrudModelSpec>({
  ctx,
  from,
  onlyIfUnchanged,
}: {
  ctx: Readonly<SupabaseCrudContext<M>>;
  from: M["DBRead"];
  onlyIfUnchanged?: boolean;
}): M["modelPrimaryKeyType"] {
  return getKeyOfSeenRow({
    from,
    primaryKey: String(ctx.dbTablePrimaryKey),
    onlyIfUnchanged,
  }) as M["modelPrimaryKeyType"];
}

async function _supabaseUpdate<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SupabaseCrudContext<M>>;
  params: {
    from: M["DBRead"];
    data: M["DBUpdate"];
    onlyIfUnchanged?: boolean;
  };
}): Promise<M["DBRead"]> {
  const { from, data, onlyIfUnchanged } = params;
  const key = _getKey<M>({ ctx, from, onlyIfUnchanged });
  const { data: updatedData } = await ctx.dbClient
    .from(ctx.tableName)
    /* oxlint-disable-next-line typescript/no-explicit-any --
       Postgrest cannot match a generic `DBUpdate` to the update type */
    .update(data as any)
    .eq(ctx.dbTablePrimaryKey, key)
    .select()
    .single<M["DBRead"]>()
    .throwOnError();
  return updatedData;
}

/**
 * Builds the `ModelCrudFunctions` adapter backed by a Supabase table for
 * `createSupabaseCrudClient`.
 */
export function createSupabaseCrudFunctions<M extends AnySupabaseCrudModelSpec>(
  ctx: Readonly<SupabaseCrudContext<M>>,
): ModelCrudFunctions<M> {
  return {
    getById: (params) => {
      return _supabaseGetById({ ctx, id: params.id });
    },
    getCount: (params) => {
      return _supabaseGetCount({ ctx, where: params.where });
    },
    getPage: (params) => {
      return _supabaseGetPage({ ctx, params });
    },
    insert: (params) => {
      return _supabaseInsert({ ctx, params });
    },
    bulkInsert: (params) => {
      return _supabaseBulkInsert({ ctx, params });
    },
    update: (params) => {
      return _supabaseUpdate({ ctx, params });
    },
    delete: async ({ from, onlyIfUnchanged }) => {
      await ctx.dbClient
        .from(ctx.tableName)
        .delete()
        .eq(ctx.dbTablePrimaryKey, _getKey<M>({ ctx, from, onlyIfUnchanged }))
        .throwOnError();
    },
    bulkDelete: async (params) => {
      const keys = params.from.map((from) => {
        return _getKey<M>({ ctx, from });
      });
      await ctx.dbClient
        .from(ctx.tableName)
        .delete()
        .in(ctx.dbTablePrimaryKey, keys)
        .throwOnError();
    },
  };
}
