import type {
  GeocodeBiasBox,
  GeocodeSearchInput,
} from "@sbfn/geocode/GeocoderProvider.types.ts";

/** Maximum number of candidates to request and return for each search. */
export const MAX_CANDIDATES = 5;

function _isValidBiasBox(box: GeocodeBiasBox): boolean {
  const { west, south, east, north } = box;
  const isLongitude = (value: number): boolean => {
    return Number.isFinite(value) && value >= -180 && value <= 180;
  };
  const isLatitude = (value: number): boolean => {
    return Number.isFinite(value) && value >= -90 && value <= 90;
  };
  return (
    isLongitude(west) &&
    isLongitude(east) &&
    isLatitude(south) &&
    isLatitude(north) &&
    west < east &&
    south < north &&
    east - west < 360
  );
}

/**
 * Builds Geoapify forward-search parameters for a free-text address lookup.
 * The caller adds credentials and sends the request.
 */
export function makeGeoapifySearchParamsFromGeocodeSearchInput(
  input: Readonly<GeocodeSearchInput>,
): URLSearchParams {
  const { text, lang, countryCode, biasBox } = input;
  const params = new URLSearchParams({
    text: text.trim(),
    limit: String(MAX_CANDIDATES),
    format: "json",
    bias: "countrycode:none",
  });
  if (lang !== undefined) {
    params.set("lang", lang);
  }
  if (countryCode !== undefined) {
    params.set("filter", `countrycode:${countryCode}`);
  }
  if (biasBox && _isValidBiasBox(biasBox)) {
    const { west, south, east, north } = biasBox;
    params.set("bias", `rect:${west},${south},${east},${north}`);
  }
  return params;
}
