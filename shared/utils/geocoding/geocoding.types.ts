/**
 * How closely a found location pins its address. Mirrors the
 * `datasets__geocoded_addresses__precision` database enum.
 */
export const GEOCODE_PRECISIONS = [
  "address",
  "street",
  "district",
  "region",
] as const;

/** How closely a found location pins its address. */
export type GeocodePrecision = (typeof GEOCODE_PRECISIONS)[number];

/**
 * One text to look up for an address. `level` is how many of the most
 * specific address columns the text leaves out: 0 is the full address.
 */
export type GeocodeChainLevel = { level: number; text: string };

/**
 * Everything to look up for one distinct address, most specific level
 * first. The server tries the levels in order and keeps the first match.
 */
export type GeocodeChain = {
  addressKey: string;
  addressText: string;
  levels: GeocodeChainLevel[];
};

/** One row of the collecting read: a distinct address and its parts. */
export type AddressPartsRow = {
  addressKey: string;
  addressText: string;
  /** One entry per address column, in order. Empty string when blank. */
  parts: string[];
};
