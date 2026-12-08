import { makeParserRegistry } from "@avandar/clients";
import { identity } from "@avandar/utils";
import { z } from "zod";
import { uuidType } from "$/lib/zodHelpers";
import { SnapshotStorageUtils } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { DashboardId } from "$/models/Dashboard/Dashboard.types";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { LocalPublicDatasetModel } from "@/models/LocalPublicDataset/LocalPublicDataset.types";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@avandar/utils/zod";

const DBReadSchema = z.object({
  bucket: z
    .union([
      z.literal(SnapshotStorageUtils.PUBLIC_BUCKET_NAME),
      z.literal(SnapshotStorageUtils.PRIVATE_BUCKET_NAME),
    ])
    .optional(),
  dashboardId: uuidType<DashboardId>(),
  datasetId: uuidType<DatasetId>(),
  parquetData: z.instanceof(Blob),
  snapshotRevision: z.string().optional(),
  downloadedAt: z.string(),
});

/** Validates local public dataset data at the model boundary. */
export const LocalPublicDatasetParsers =
  makeParserRegistry<LocalPublicDatasetModel>().build({
    modelName: "LocalPublicDataset",
    DBReadSchema,
    fromDBReadToModelRead: identity,
    fromModelInsertToDBInsert: identity,
    fromModelUpdateToDBUpdate: identity,
  });

/** Do not remove these tests! */
type CrudTypes = LocalPublicDatasetModel;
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
