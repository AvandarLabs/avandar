import { makeParserRegistry } from "@avandar/clients";
import {
  camelCaseKeysDeep,
  nullsToUndefinedDeep,
  snakeCaseKeysDeep,
  undefinedsToNullsDeep,
} from "@avandar/utils";
import { z } from "zod";
import { supabaseJSONSchema } from "$/lib/zodHelpers.ts";
import type {
  KeptVersionId,
  KeptVersionModel,
} from "$/models/KeptVersion/KeptVersion.types.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Expect, UUID } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  created_at: z.iso.datetime({ offset: true }),
  deletion_id: z.uuid().nullable(),
  field_name: z.string(),
  id: z.uuid(),
  operation_id: z.uuid(),
  previous_user_id: z.uuid().nullable(),
  replacing_user_id: z.uuid(),
  reviewed_at: z.iso.datetime({ offset: true }).nullable(),
  row_id: z.uuid(),
  table_id: z.string(),
  value: supabaseJSONSchema,
  workspace_id: z.uuid().nullable(),
});

type ModelReadWithoutValue = Omit<KeptVersionModel["Read"], "value">;

/** Converts every column except `value`, which is kept as it was stored. */
function _toDBRow<Row extends object>(
  model: Readonly<Record<string, unknown>>,
): Row {
  const { value, ...row } = model;
  return {
    ...undefinedsToNullsDeep(snakeCaseKeysDeep(row)),
    ...(value === undefined ? {} : { value }),
  } as Row;
}

/**
 * Parses `public.sync_replaced_versions` rows. `value` is a field of any other
 * table, so its names and its empty values stay as they are, in both
 * directions.
 */
export const KeptVersionParsers = makeParserRegistry<KeptVersionModel>().build({
  modelName: "KeptVersion",
  DBReadSchema,
  fromDBReadToModelRead: (databaseReadRow): KeptVersionModel["Read"] => {
    const { value, ...row } = databaseReadRow;
    const modelRow = nullsToUndefinedDeep(
      camelCaseKeysDeep(row),
    ) as ModelReadWithoutValue;
    return {
      ...modelRow,
      deletionId: modelRow.deletionId as UUID | undefined,
      id: modelRow.id as KeptVersionId,
      operationId: modelRow.operationId as UUID,
      previousUserId: modelRow.previousUserId as User.Id | undefined,
      replacingUserId: modelRow.replacingUserId as User.Id,
      rowId: modelRow.rowId as UUID,
      value,
      workspaceId: modelRow.workspaceId as Workspace.Id | undefined,
    };
  },
  fromModelInsertToDBInsert: (model): KeptVersionModel["DBInsert"] => {
    return _toDBRow(model);
  },
  fromModelUpdateToDBUpdate: (model): KeptVersionModel["DBUpdate"] => {
    return _toDBRow(model);
  },
});

/** Do not remove these tests! */
type CrudTypes = KeptVersionModel;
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
