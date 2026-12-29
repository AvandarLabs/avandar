import type { GeocodePrecision } from "$/utils/geocoding/geocoding.types.ts";

/**
 * Outcome of looking up one address text with a geocoding provider.
 *
 * Used by batch workers and preview lookups to pass provider results into
 * chain resolution without coupling to a specific provider wire format.
 */
export type GeocodeLookupResult = {
  text: string;
  isFound: boolean;
  latitude: number | undefined;
  longitude: number | undefined;
  label: string | undefined;
  confidence: number | undefined;
  /** The provider's result type, for example "building" or "city". */
  resultType: string | undefined;
};

/**
 * Final location resolution for one distinct dataset address, ready to persist
 * or display in a preview.
 *
 * Produced once a chain either matches a valid provider result or exhausts
 * every fallback level without a match.
 */
export type ResolvedGeocodeAddress = {
  addressKey: string;
  addressText: string;
  status: "found" | "not_found";
  latitude: number | undefined;
  longitude: number | undefined;
  precision: GeocodePrecision | undefined;
  matchedLevel: number | undefined;
  matchedLabel: string | undefined;
  confidence: number | undefined;
};
