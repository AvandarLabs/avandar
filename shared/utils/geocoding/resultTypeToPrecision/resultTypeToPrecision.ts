import type { GeocodePrecision } from "$/utils/geocoding/geocoding.types.ts";

const RESULT_TYPE_PRECISION: ReadonlyMap<string, GeocodePrecision> = new Map([
  ["building", "address"],
  ["amenity", "address"],
  ["street", "street"],
  ["suburb", "district"],
  ["district", "district"],
  ["postcode", "district"],
  ["city", "district"],
  ["county", "district"],
  ["state", "region"],
  ["country", "region"],
]);

/**
 * Maps a geocoding provider's result type to an Avandar precision level,
 * falling back to the chain level when the result type is absent or unknown.
 *
 * Use this when normalizing provider responses into stored or previewed
 * location precision, such as during batch resolution or single-address
 * previews.
 */
export function resultTypeToPrecision(
  options: Readonly<{
    resultType: string | undefined;
    level: number;
  }>,
): GeocodePrecision {
  if (options.resultType !== undefined) {
    const mapped = RESULT_TYPE_PRECISION.get(options.resultType);
    if (mapped !== undefined) {
      return mapped;
    }
  }

  return options.level === 0 ? "street" : "district";
}
