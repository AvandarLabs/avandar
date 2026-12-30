import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";
import type { SupabaseCrudModelSpec } from "$/models/SupabaseCrudModelSpec.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Enums } from "$/types/database.types.ts";
import type { GeocodePrecision } from "$/utils/geocoding/geocoding.types.ts";
import type { Model } from "@avandar/models";
import type { Expect, IsEqual, UUID } from "@avandar/utils";
import type { SetOptional } from "type-fest";

/** Identifies one found location. */
export type GeocodedAddressId = UUID<"GeocodedAddress">;

/** Whether an address has a location: `found` or `not_found`. */
export type GeocodedAddressStatus =
  Enums<"datasets__geocoded_addresses__status">;

/** How closely a found location pins its address. */
export type GeocodedAddressPrecision =
  Enums<"datasets__geocoded_addresses__precision">;

/** Who placed a location: the lookup service or an editor by hand. */
export type GeocodedAddressSource =
  Enums<"datasets__geocoded_addresses__source">;

/**
 * Where one distinct address of a dataset is. The load step joins these to
 * the dataset's rows by `addressKey` to fill the location columns, and the
 * review screen lists them.
 */
export type GeocodedAddressRead = Model.Base<
  "GeocodedAddress",
  {
    /** The address's normalized key, unique within the dataset. */
    addressKey: string;

    /** The address as written, for the review list. */
    addressText: string;

    /** How sure the lookup service was, from 0 to 1. */
    confidence: number | undefined;

    /** Timestamp of when the address was first located. */
    createdAt: string;

    /** The dataset the address belongs to. */
    datasetId: Dataset.Id;

    /** The found location's unique identifier. */
    id: GeocodedAddressId;

    /** Latitude, undefined when the address was not found. */
    latitude: number | undefined;

    /** Longitude, undefined when the address was not found. */
    longitude: number | undefined;

    /** What the lookup service matched, or the label chosen by hand. */
    matchedLabel: string | undefined;

    /** Which lookup level matched: 0 is the full address. */
    matchedLevel: number | undefined;

    /** How closely the location pins the address. */
    precision: GeocodedAddressPrecision | undefined;

    /** Who placed the location. */
    source: GeocodedAddressSource;

    /** Whether the address has a location. */
    status: GeocodedAddressStatus;

    /** Timestamp of the last change. */
    updatedAt: string;

    /** Workspace of the dataset. */
    workspaceId: Workspace.Id;
  }
>;

/**
 * The hint `rpc_datasets__set_manual_location` and
 * `rpc_datasets__clear_manual_location` raise when they refuse. The review
 * screen maps each one to translated copy.
 */
export type GeocodedAddressManualLocationErrorHint =
  | "dataset_editor_required"
  | "location_invalid"
  | "no_binding";

type GeocodedAddressCrudSpec = {
  tableName: "datasets__geocoded_addresses";
  modelName: "GeocodedAddress";
  modelPrimaryKeyType: GeocodedAddressId;
  modelTypes: {
    Read: GeocodedAddressRead;
    Insert: SetOptional<
      GeocodedAddressRead,
      | "confidence"
      | "createdAt"
      | "id"
      | "latitude"
      | "longitude"
      | "matchedLabel"
      | "matchedLevel"
      | "precision"
      | "updatedAt"
    >;
    Update: Partial<GeocodedAddressRead>;
  };
};

/** CRUD type definitions for the GeocodedAddress model. */
export type GeocodedAddressModel = SupabaseCrudModelSpec<
  GeocodedAddressCrudSpec,
  { dbTablePrimaryKey: "id" }
>;

/** Keeps the database enum and the shared precision type aligned. */
// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore Type tests - this variable is intentionally not used
type PrecisionConsistencyTests = [
  Expect<IsEqual<GeocodedAddressPrecision, GeocodePrecision>>,
];
