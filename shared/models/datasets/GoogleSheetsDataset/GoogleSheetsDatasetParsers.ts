import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import { camelCaseKeysDeep, pipe, snakeCaseKeysDeep } from "@avandar/utils";
import { z } from "zod";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types.ts";
import type {
  GoogleSheetsDatasetId,
  GoogleSheetsDatasetModel,
} from "$/models/datasets/GoogleSheetsDataset/GoogleSheetsDataset.types.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  created_at: z.iso.datetime({ offset: true }),
  dataset_id: z.uuid(),
  google_document_id: z.string(),
  // A Google account id, not a UUID. `google-auth-callback` sets
  // `tokens__google.google_account_id` from the id token's `sub`, which is a
  // numeric string, and this column is a `text` foreign key onto it.
  google_account_id: z.string(),
  id: z.uuid(),
  rows_to_skip: z.number(),
  sheet_name: z.string().nullable(),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
});

/** Validates google sheets dataset data at the model boundary. */
export const GoogleSheetsDatasetParsers =
  makeParserRegistry<GoogleSheetsDatasetModel>().build({
    modelName: "GoogleSheetsDataset",
    DBReadSchema,
    fromDBReadToModelRead: pipe(camelCaseKeysDeep, (obj) => {
      return Model.make("GoogleSheetsDataset", {
        ...obj,
        id: obj.id as GoogleSheetsDatasetId,
        datasetId: obj.datasetId as DatasetId,
        workspaceId: obj.workspaceId as Workspace.Id,
      });
    }),
    fromModelInsertToDBInsert: snakeCaseKeysDeep,
    fromModelUpdateToDBUpdate: snakeCaseKeysDeep,
  });

/** Do not remove these tests! */
type CrudTypes = GoogleSheetsDatasetModel;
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
