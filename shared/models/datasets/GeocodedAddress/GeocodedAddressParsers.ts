import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  excludeNullsExceptInProps,
  nullsToUndefinedDeep,
  snakeCaseKeysDeep,
  undefinedsToNullsDeep,
} from "@avandar/utils";
import { z } from "zod";
import { GEOCODE_PRECISIONS } from "$/utils/geocoding/geocoding.types.ts";
import type { GeocodedAddressModel } from "$/models/datasets/GeocodedAddress/GeocodedAddress.types.ts";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  address_key: z.string(),
  address_text: z.string(),
  confidence: z.number().nullable(),
  created_at: z.iso.datetime({ offset: true }),
  dataset_id: z.uuid(),
  id: z.uuid(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  matched_label: z.string().nullable(),
  matched_level: z.number().nullable(),
  precision: z.enum(GEOCODE_PRECISIONS).nullable(),
  source: z.enum(["provider", "manual"]),
  status: z.enum(["found", "not_found"]),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
});

function _snakeCaseRow(
  row: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  return excludeNullsExceptInProps([
    "confidence",
    "latitude",
    "longitude",
    "matched_label",
    "matched_level",
    "precision",
  ])(undefinedsToNullsDeep(snakeCaseKeysDeep(row)));
}

/**
 * Converts `public.datasets__geocoded_addresses` rows to and from the
 * `GeocodedAddress` model. Null columns read as `undefined`.
 *
 * Use it when reading found-location rows into the model, for example a
 * dataset location list or a review screen.
 */
export const GeocodedAddressParsers =
  makeParserRegistry<GeocodedAddressModel>().build({
    modelName: "GeocodedAddress",
    DBReadSchema,
    fromDBReadToModelRead: (databaseReadRow): GeocodedAddressModel["Read"] => {
      const modelRow = nullsToUndefinedDeep(
        camelCaseKeysDeep(databaseReadRow),
      ) as GeocodedAddressModel["Read"];
      return Model.make("GeocodedAddress", modelRow);
    },
    fromModelInsertToDBInsert: (model) => {
      return _snakeCaseRow(model) as GeocodedAddressModel["DBInsert"];
    },
    fromModelUpdateToDBUpdate: (model) => {
      return _snakeCaseRow(model);
    },
  });

/** Keeps the database schema and CRUD row types aligned. */
type CrudTypes = GeocodedAddressModel;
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
