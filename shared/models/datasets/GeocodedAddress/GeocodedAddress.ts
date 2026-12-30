/* oxlint-disable typescript/no-namespace */
import type {
  GeocodedAddressId,
  GeocodedAddressManualLocationErrorHint,
  GeocodedAddressModel,
  GeocodedAddressPrecision,
  GeocodedAddressSource,
  GeocodedAddressStatus,
} from "$/models/datasets/GeocodedAddress/GeocodedAddress.types.ts";

/** Parsers for persisted found location rows. */
export { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddressParsers.ts";

/** Public namespace for one found location of a dataset. */
export namespace GeocodedAddress {
  /** Selects a CRUD variant of the model. */
  export type T<K extends keyof GeocodedAddressModel = "Read"> =
    GeocodedAddressModel[K];

  /** Identifies one found location. */
  export type Id = GeocodedAddressId;

  /** Whether an address has a location. */
  export type Status = GeocodedAddressStatus;

  /** How closely a found location pins its address. */
  export type Precision = GeocodedAddressPrecision;

  /** Who placed a location. */
  export type Source = GeocodedAddressSource;

  /** The hint a refused manual location change raises. */
  export type ManualLocationErrorHint = GeocodedAddressManualLocationErrorHint;
}
