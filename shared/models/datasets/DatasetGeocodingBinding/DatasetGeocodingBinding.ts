/* oxlint-disable typescript/no-namespace */
import type {
  DatasetGeocodingBindingId,
  DatasetGeocodingBindingModel,
  DatasetGeocodingBindingSaveErrorHint,
} from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding.types.ts";

/** Parsers for persisted location settings rows. */
export { DatasetGeocodingBindingParsers } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBindingParsers.ts";

/** Public namespace for a dataset's location settings. */
export namespace DatasetGeocodingBinding {
  /** Selects a CRUD variant of the model. */
  export type T<K extends keyof DatasetGeocodingBindingModel = "Read"> =
    DatasetGeocodingBindingModel[K];

  /** Identifies one dataset's location settings. */
  export type Id = DatasetGeocodingBindingId;

  /** The hint a refused save raises. */
  export type SaveErrorHint = DatasetGeocodingBindingSaveErrorHint;
}
