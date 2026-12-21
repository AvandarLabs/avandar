import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  excludeNullsDeep,
  snakeCaseKeysDeep,
  undefinedsToNullsDeep,
} from "@avandar/utils";
import { z } from "zod";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn.ts";
import type {
  DatasetGeocodingBindingId,
  DatasetGeocodingBindingModel,
} from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding.types.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { ModelCrudParserRegistry } from "@avandar/clients";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  address_column_ids: z.array(z.uuid()),
  consented_at: z.iso.datetime({ offset: true }),
  consented_by: z.uuid(),
  country_code: z.string(),
  created_at: z.iso.datetime({ offset: true }),
  dataset_id: z.uuid(),
  id: z.uuid(),
  language: z.string(),
  latitude_column_id: z.uuid(),
  longitude_column_id: z.uuid(),
  match_column_id: z.uuid(),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
});

function _snakeCaseRow(
  row: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return excludeNullsDeep(undefinedsToNullsDeep(snakeCaseKeysDeep(row)));
}

function _coerceDesktopAddressColumnIds(
  row: DatasetGeocodingBindingModel["DBRead"],
): DatasetGeocodingBindingModel["DBRead"] {
  if (typeof row !== "object" || row === null || Array.isArray(row)) {
    return row;
  }

  const rawAddressColumnIds = row.address_column_ids as unknown;
  if (typeof rawAddressColumnIds !== "string") {
    return row;
  }

  try {
    const parsed = JSON.parse(rawAddressColumnIds) as unknown;
    if (!Array.isArray(parsed)) {
      return row;
    }
    return {
      ...row,
      address_column_ids: parsed as string[],
    };
  } catch {
    // Leave invalid JSON intact so DBReadSchema reports a structured ZodError.
    return row;
  }
}

const baseParsers = makeParserRegistry<DatasetGeocodingBindingModel>().build({
  modelName: "DatasetGeocodingBinding",
  DBReadSchema,
  fromDBReadToModelRead: (
    databaseReadRow,
  ): DatasetGeocodingBindingModel["Read"] => {
    const modelRow = camelCaseKeysDeep(
      databaseReadRow,
    ) as DatasetGeocodingBindingModel["Read"];
    return Model.make("DatasetGeocodingBinding", {
      ...modelRow,
      addressColumnIds: modelRow.addressColumnIds as DatasetColumn.Id[],
      consentedBy: modelRow.consentedBy as User.Id,
      datasetId: modelRow.datasetId as Dataset.Id,
      id: modelRow.id as DatasetGeocodingBindingId,
      latitudeColumnId: modelRow.latitudeColumnId as DatasetColumn.Id,
      longitudeColumnId: modelRow.longitudeColumnId as DatasetColumn.Id,
      matchColumnId: modelRow.matchColumnId as DatasetColumn.Id,
      workspaceId: modelRow.workspaceId as Workspace.Id,
    });
  },
  fromModelInsertToDBInsert: (model) => {
    return _snakeCaseRow(model) as DatasetGeocodingBindingModel["DBInsert"];
  },
  fromModelUpdateToDBUpdate: (model) => {
    return _snakeCaseRow(model) as DatasetGeocodingBindingModel["DBUpdate"];
  },
});

/**
 * Converts `public.datasets__geocoding_bindings` rows to and from the
 * `DatasetGeocodingBinding` model. `DatasetGeocodingBindingClient` uses it.
 * The address column ids keep their stored order, most specific first,
 * because the address key depends on that order. Desktop SQLite stores
 * `address_column_ids` as a JSON string, which is decoded before schema
 * validation.
 */
export const DatasetGeocodingBindingParsers = {
  ...baseParsers,
  fromDBReadToModelRead: (databaseReadRow) => {
    return baseParsers.fromDBReadToModelRead(
      _coerceDesktopAddressColumnIds(databaseReadRow),
    );
  },
} satisfies ModelCrudParserRegistry<DatasetGeocodingBindingModel>;

/** Keeps the database schema and CRUD row types aligned. */
type CrudTypes = DatasetGeocodingBindingModel;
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
