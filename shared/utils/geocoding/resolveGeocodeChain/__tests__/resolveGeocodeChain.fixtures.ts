/**
 * Chain and lookup result builders shared by the `resolveGeocodeChain` unit
 * test suites.
 */
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types.ts";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types.ts";

/**
 * Builds a fallback chain for one fixed test address with the given levels,
 * so each test states only the levels it walks.
 */
export function makeChain(levels: GeocodeChain["levels"]): GeocodeChain {
  return {
    addressKey: "av larco 123, miraflores, lima",
    addressText: "Av Larco 123, Miraflores, Lima",
    levels,
  };
}

/**
 * Builds a provider lookup result that found a match, defaulting to a valid
 * high-confidence building match. Tests override only the fields under test.
 */
export function makeFoundResult(
  overrides: Partial<GeocodeLookupResult> & { text: string },
): GeocodeLookupResult {
  return {
    isFound: true,
    latitude: -12.1211,
    longitude: -77.0297,
    label: "Av Larco 123, Miraflores, Lima, Peru",
    confidence: 0.9,
    resultType: "building",
    ...overrides,
  };
}
