import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  nullsToUndefinedDeep,
  pipe,
  snakeCaseKeysDeep,
} from "@avandar/utils";
import { z } from "zod";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types.ts";
import type {
  VirtualDatasetId,
  VirtualDatasetModel,
} from "$/models/datasets/VirtualDataset/VirtualDataset.types.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  id: z.uuid(),
  dataset_id: z.uuid(),
  workspace_id: z.uuid(),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  raw_sql: z.string(),
  is_places: z.boolean(),
  linked_source_dataset_id: z.uuid().nullable(),
});

/** Validates virtual dataset data at the model boundary. */
export const VirtualDatasetParsers =
  makeParserRegistry<VirtualDatasetModel>().build({
    modelName: "VirtualDataset",
    DBReadSchema,
    fromDBReadToModelRead: pipe(
      camelCaseKeysDeep,
      nullsToUndefinedDeep,
      (obj) => {
        return Model.make("VirtualDataset", {
          ...obj,
          id: obj.id as VirtualDatasetId,
          datasetId: obj.datasetId as DatasetId,
          linkedSourceDatasetId: obj.linkedSourceDatasetId as
            | DatasetId
            | undefined,
          workspaceId: obj.workspaceId as Workspace.Id,
        });
      },
    ),
    fromModelInsertToDBInsert: snakeCaseKeysDeep,
    fromModelUpdateToDBUpdate: snakeCaseKeysDeep,
  });

/** Do not remove these tests! */
type CrudTypes = VirtualDatasetModel;
// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore Type tests - this variable is intentionally not used
type ZodConsistencyTests = [
  // Check that the DBReadSchema is consistent with the DBRead type.
  Expect<
    ZodSchemaEqualsTypes<
      typeof DBReadSchema,
      { input: CrudTypes["DBRead"]; output: CrudTypes["DBRead"] }
    >
  >,
];
