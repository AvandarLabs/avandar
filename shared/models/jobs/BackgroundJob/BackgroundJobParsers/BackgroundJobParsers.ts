import { makeParserRegistry } from "@avandar/clients";
import {
  camelCaseKeysDeep,
  excludeNullsExceptInProps,
  nullsToUndefinedDeep,
  snakeCaseKeysDeep,
  undefinedsToNullsDeep,
} from "@avandar/utils";
import { z } from "zod";
import { supabaseJSONSchema } from "$/lib/zodHelpers.ts";
import { Constants } from "$/types/database.types.ts";
import type {
  BackgroundJobModel,
  BackgroundJobResult,
} from "$/models/jobs/BackgroundJob/BackgroundJob.types.ts";
import type { Json } from "$/types/database.types.ts";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  attempt_count: z.number(),
  created_at: z.iso.datetime({ offset: true }),
  created_by: z.uuid(),
  dataset_id: z.uuid().nullable(),
  error_code: z.string().nullable(),
  finished_at: z.iso.datetime({ offset: true }).nullable(),
  heartbeat_at: z.iso.datetime({ offset: true }).nullable(),
  id: z.uuid(),
  job_type: z.enum(Constants.public.Enums.background_jobs__type),
  progress_current: z.number(),
  progress_total: z.number(),
  result: supabaseJSONSchema.nullable(),
  started_at: z.iso.datetime({ offset: true }).nullable(),
  status: z.enum(Constants.public.Enums.background_jobs__status),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
});

type ModelReadWithoutResult = Omit<BackgroundJobModel["Read"], "result">;
type DBInsertWithoutResult = Omit<BackgroundJobModel["DBInsert"], "result">;
type DBUpdateWithoutResult = Omit<BackgroundJobModel["DBUpdate"], "result">;

/** Nullable columns that must reach the database as `null`. */
const NULLABLE_COLUMNS = [
  "dataset_id",
  "error_code",
  "finished_at",
  "heartbeat_at",
  "started_at",
] as const;

function _readResult(result: Json | null): BackgroundJobResult | undefined {
  if (result === null) {
    return undefined;
  }
  if (typeof result !== "object" || Array.isArray(result)) {
    throw new Error("Background job result must be a JSON object.");
  }
  return result;
}

/** Converts every column except `result`, whose keys stay as stored. */
function _camelCaseReadRow(
  row: Omit<BackgroundJobModel["DBRead"], "result">,
): ModelReadWithoutResult {
  // camelCaseKeysDeep and nullsToUndefinedDeep drop branded IDs and
  // model field types, so TypeScript cannot prove the rebuilt row.
  const camelCaseRow = camelCaseKeysDeep(row) as ModelReadWithoutResult;
  return nullsToUndefinedDeep(camelCaseRow) as ModelReadWithoutResult;
}

function _snakeCaseInsertRow(
  row: Omit<BackgroundJobModel["Insert"], "result">,
): DBInsertWithoutResult {
  // snakeCaseKeysDeep and excludeNullsExceptInProps return untyped
  // objects, so TypeScript cannot prove the insert row shape.
  const snakeCaseRow = snakeCaseKeysDeep(row) as DBInsertWithoutResult;
  const nullableRow = undefinedsToNullsDeep(snakeCaseRow);
  return excludeNullsExceptInProps(NULLABLE_COLUMNS)(
    nullableRow,
  ) as DBInsertWithoutResult;
}

function _snakeCaseUpdateRow(
  row: Omit<BackgroundJobModel["Update"], "result">,
): DBUpdateWithoutResult {
  // snakeCaseKeysDeep and excludeNullsExceptInProps return untyped
  // objects, so TypeScript cannot prove the update row shape.
  const snakeCaseRow = snakeCaseKeysDeep(row) as DBUpdateWithoutResult;
  const nullableRow = undefinedsToNullsDeep(snakeCaseRow);
  return excludeNullsExceptInProps(NULLABLE_COLUMNS)(
    nullableRow,
  ) as DBUpdateWithoutResult;
}

/**
 * Parses `public.background_jobs` rows. Only `result` keeps its keys as
 * stored, in both directions.
 */
export const BackgroundJobParsers =
  makeParserRegistry<BackgroundJobModel>().build({
    modelName: "BackgroundJob",
    DBReadSchema,
    fromDBReadToModelRead: (databaseReadRow): BackgroundJobModel["Read"] => {
      const { result, ...row } = databaseReadRow;
      return {
        ..._camelCaseReadRow(row),
        result: _readResult(result),
      };
    },
    fromModelInsertToDBInsert: (model) => {
      const { result, ...row } = model;
      return {
        ..._snakeCaseInsertRow(row),
        result: result ?? null,
      };
    },
    fromModelUpdateToDBUpdate: (model) => {
      const { result, ...row } = model;
      return {
        ..._snakeCaseUpdateRow(row),
        ...(result === undefined ? {} : { result }),
      };
    },
  });

/** Do not remove these tests! */
type CrudTypes = BackgroundJobModel;
// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore Type tests - this variable is intentionally not used
type ZodConsistencyTests = [
  Expect<
    ZodSchemaEqualsTypes<
      typeof DBReadSchema,
      { input: CrudTypes["DBRead"]; output: CrudTypes["DBRead"] }
    >
  >,
];
