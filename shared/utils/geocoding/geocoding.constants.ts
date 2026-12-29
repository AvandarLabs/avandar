/**
 * The most address columns one dataset's location settings may use. The
 * `datasets__geocoding_bindings` table and its save RPC check the same
 * number.
 */
export const MAX_ADDRESS_COLUMNS = 6;

/**
 * Maximum UTF-8 byte length of a normalized `address_key`. Matched by
 * `datasets__geocoded_addresses` and `rpc_datasets__set_manual_location`
 * to stay safely below PostgreSQL's btree index entry limit.
 */
export const MAX_ADDRESS_KEY_BYTES = 2_000;

/**
 * Maximum UTF-8 byte length of an `addressText` or lookup level text.
 * Matches `rpc_background_jobs__start_geocode_dataset` while accommodating
 * 2,000-byte multibyte keys plus translated country suffixes.
 */
export const MAX_GEOCODE_TEXT_BYTES = 2_500;

/** How many texts one address may try, from the full address down. */
export const MAX_CHAIN_LEVELS = 3;

/** The most distinct addresses one run may send to the server. */
export const MAX_CHAINS_PER_JOB = 10_000;

/** The lowest confidence a full-address (level 0) match needs. */
export const MIN_ADDRESS_LEVEL_CONFIDENCE = 0.4;
