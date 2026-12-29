/** A map view in WGS 84 degrees, used to prefer nearby results. */
export type GeocodeBiasBox = {
  west: number;
  south: number;
  east: number;
  north: number;
};

/**
 * Free-text search with optional label language, country filter and
 * geographic bias.
 */
export type GeocodeSearchInput = {
  text: string;
  lang?: string;
  countryCode?: string;
  biasBox?: GeocodeBiasBox;
};

/** Match level for explaining the precision of a candidate's coordinates. */
export type GeocodePrecision =
  | "building"
  | "place"
  | "street"
  | "district"
  | "city"
  | "region"
  | "postcode"
  | "country"
  | "unknown";

/** One address match with optional evidence for comparing or reviewing pins. */
export type GeocodeCandidate = {
  label: string;
  latitude: number;
  longitude: number;

  /** The provider's confidence, 0 to 1, or 0 when unavailable. */
  confidence: number;
  /** Distinguishes missing confidence from a reported zero. */
  hasConfidence?: boolean;
  precision?: GeocodePrecision;
  /** Validated raw provider result type for the winning match. */
  resultType?: string;
  matchType?: string;
  countryCode?: string;
  street?: string;
  houseNumber?: string;
  unit?: string;
  locality?: string;
  district?: string;
  postcode?: string;
  source?: string;
  attribution?: string;
  providerId?: string;
  buildingConfidence?: number;
  streetConfidence?: number;
  cityConfidence?: number;
};

/**
 * Looks up an address. The `geocode` route depends only on this, so the
 * provider (Geoapify today) can be swapped without a client release.
 */
export type GeocoderProvider = {
  search: (
    options: Readonly<GeocodeSearchInput & { signal?: AbortSignal }>,
  ) => Promise<GeocodeCandidate[]>;
};
