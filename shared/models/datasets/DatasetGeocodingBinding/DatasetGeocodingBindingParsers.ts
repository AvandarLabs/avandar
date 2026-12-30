import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  excludeNullsDeep,
  isString,
  snakeCaseKeysDeep,
  undefinedsToNullsDeep,
} from "@avandar/utils";
import { z } from "zod";
import type { DatasetGeocodingBindingModel } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding.types.ts";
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

  const rawAddressColumnIds: unknown = row.address_column_ids;
  if (typeof rawAddressColumnIds !== "string") {
    return row;
  }

  try {
    const parsed: unknown = JSON.parse(rawAddressColumnIds);
    if (!Array.isArray(parsed)) {
      return row;
    }
    const addressColumnIds = parsed.filter(isString);
    if (addressColumnIds.length !== parsed.length) {
      return row;
    }
    return {
      ...row,
      address_column_ids: addressColumnIds,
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
    return Model.make("DatasetGeocodingBinding", modelRow);
  },
  fromModelInsertToDBInsert: (model) => {
    return _snakeCaseRow(model) as DatasetGeocodingBindingModel["DBInsert"];
  },
  fromModelUpdateToDBUpdate: (model) => {
    return _snakeCaseRow(model);
  },
});

/**
 * Converts `public.datasets__geocoding_bindings` rows to and from the
 * `DatasetGeocodingBinding` model. The address column ids keep their stored
 * order, most specific first, because the address key depends on that order.
 * Desktop SQLite stores `address_column_ids` as a JSON string, which is
 * decoded before schema validation.
 *
 * Use it when reading or writing location settings rows, for example a
 * dataset settings load or a save of the address columns.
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
