/**
 * The most address columns one dataset's location settings may use. The
 * `datasets__geocoding_bindings` table and its save RPC check the same
 * number.
 */
export const MAX_ADDRESS_COLUMNS = 6;

/** How many texts one address may try, from the full address down. */
export const MAX_CHAIN_LEVELS = 3;

/** The most distinct addresses one run may send to the server. */
export const MAX_CHAINS_PER_JOB = 10_000;

/** The lowest confidence a full-address (level 0) match needs. */
export const MIN_ADDRESS_LEVEL_CONFIDENCE = 0.4;
