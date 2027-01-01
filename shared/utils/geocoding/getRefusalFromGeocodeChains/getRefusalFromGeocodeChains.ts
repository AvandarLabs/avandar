import { z } from "zod";
import {
  MAX_ADDRESS_KEY_BYTES,
  MAX_CHAIN_LEVELS,
  MAX_CHAINS_PER_JOB,
  MAX_GEOCODE_TEXT_BYTES,
} from "$/utils/geocoding/geocoding.constants.ts";
import type { GeocodeChainLevel } from "$/utils/geocoding/geocoding.types.ts";

/**
 * Why a selection of addresses cannot be sent: `chains_invalid` when it is
 * empty, or any address breaks a limit or cannot be stored,
 * `too_many_addresses` when it holds more than one run may look up. Both are
 * hints `rpc_background_jobs__start_geocode_dataset` raises too.
 */
export type GeocodeChainsRefusal = "chains_invalid" | "too_many_addresses";

const UTF8_ENCODER = new TextEncoder();

function _makeBoundedTextSchema(maxBytes: number): z.ZodString {
  return z.string().refine((text) => {
    // `trim` only tests for blank text here. It counts a byte order mark as
    // blank, and the text itself is never changed. Postgres cannot store a
    // NUL character as jsonb, so the database would fail without a hint.
    return (
      text.trim() !== "" &&
      !text.includes("\0") &&
      UTF8_ENCODER.encode(text).byteLength <= maxBytes
    );
  });
}

function _areLevelsDistinctAndIncreasing(
  levels: readonly GeocodeChainLevel[],
): boolean {
  const distinctTexts = new Set(
    levels.map(({ text }) => {
      return text;
    }),
  );
  return (
    distinctTexts.size === levels.length &&
    levels.every(({ level }, index) => {
      return index === 0 || level > levels[index - 1]!.level;
    })
  );
}

const GeocodeChainsSchema = z
  .array(
    z.strictObject({
      addressKey: _makeBoundedTextSchema(MAX_ADDRESS_KEY_BYTES),
      addressText: _makeBoundedTextSchema(MAX_GEOCODE_TEXT_BYTES),
      levels: z
        .array(
          z.strictObject({
            level: z
              .int()
              .min(0)
              .max(MAX_CHAIN_LEVELS - 1),
            text: _makeBoundedTextSchema(MAX_GEOCODE_TEXT_BYTES),
          }),
        )
        .min(1)
        .max(MAX_CHAIN_LEVELS)
        .refine(_areLevelsDistinctAndIncreasing),
    }),
  )
  .min(1)
  .refine((chains) => {
    const distinctKeys = new Set(
      chains.map(({ addressKey }) => {
        return addressKey;
      }),
    );
    return distinctKeys.size === chains.length;
  });

/**
 * Gets the reason a whole selection of addresses must not be sent for
 * lookup, or undefined when every address can be stored and is within the
 * limits the database checks. One bad address refuses them all. Nothing is
 * trimmed, truncated or dropped, and the answer never quotes an address.
 *
 * Use it before anything leaves the app, for example before a person agrees
 * to send their addresses, and wherever chains arrive from an untrusted
 * caller. It takes `unknown` for that second case.
 *
 * @param chains The lookup chains the person selected.
 */
export function getRefusalFromGeocodeChains(
  chains: unknown,
): GeocodeChainsRefusal | undefined {
  // Checked first so an oversized list is never walked.
  if (Array.isArray(chains) && chains.length > MAX_CHAINS_PER_JOB) {
    return "too_many_addresses";
  }
  return GeocodeChainsSchema.safeParse(chains).success
    ? undefined
    : "chains_invalid";
}
