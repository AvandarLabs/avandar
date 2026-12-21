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
  job_type: z.enum(["geocode_dataset"]),
  progress_current: z.number(),
  progress_total: z.number(),
  result: supabaseJSONSchema.nullable(),
  started_at: z.iso.datetime({ offset: true }).nullable(),
  status: z.enum(["queued", "running", "succeeded", "failed", "cancelled"]),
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

/** Converts every column except `result`, whose keys stay as stored. */
function _camelCaseReadRow(
  row: Omit<BackgroundJobModel["DBRead"], "result">,
): ModelReadWithoutResult {
  const camelCaseRow = camelCaseKeysDeep(row) as ModelReadWithoutResult;
  return nullsToUndefinedDeep(camelCaseRow) as ModelReadWithoutResult;
}

function _snakeCaseInsertRow(
  row: Omit<BackgroundJobModel["Insert"], "result">,
): DBInsertWithoutResult {
  const snakeCaseRow = snakeCaseKeysDeep(row) as DBInsertWithoutResult;
  const nullableRow = undefinedsToNullsDeep(snakeCaseRow);
  return excludeNullsExceptInProps(NULLABLE_COLUMNS)(
    nullableRow,
  ) as DBInsertWithoutResult;
}

function _snakeCaseUpdateRow(
  row: Omit<BackgroundJobModel["Update"], "result">,
): DBUpdateWithoutResult {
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
        result: (result ?? undefined) as BackgroundJobResult | undefined,
      };
    },
    fromModelInsertToDBInsert: (model) => {
      const { result, ...row } = model;
      return {
        ..._snakeCaseInsertRow(row),
        result: (result ?? null) as Json,
      };
    },
    fromModelUpdateToDBUpdate: (model) => {
      const { result, ...row } = model;
      return {
        ..._snakeCaseUpdateRow(row),
        ...(result === undefined ? {} : { result: result as Json }),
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
