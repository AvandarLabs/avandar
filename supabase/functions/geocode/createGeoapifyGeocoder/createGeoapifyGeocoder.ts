import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import {
  BAD_GATEWAY,
  BAD_REQUEST,
  GATEWAY_TIMEOUT,
  TOO_MANY_REQUESTS,
} from "@sbfn/_shared/httpCodes.ts";
import {
  fetchGeoapifyResults,
  GeoapifyCancellationError,
} from "@sbfn/geocode/createGeoapifyGeocoder/fetchGeoapifyResults.ts";
import { makeGeoapifySearchParamsFromGeocodeSearchInput } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeoapifySearchParamsFromGeocodeSearchInput/makeGeoapifySearchParamsFromGeocodeSearchInput.ts";
import { makeGeocodeCandidatesFromGeoapifyResults } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeocodeCandidatesFromGeoapifyResults/makeGeocodeCandidatesFromGeoapifyResults.ts";
import { z } from "zod";
import type {
  GeocodeCandidate,
  GeocodePrecision,
  GeocoderProvider,
} from "@sbfn/geocode/GeocoderProvider.types.ts";

const GEOAPIFY_SEARCH_URL = "https://api.geoapify.com/v1/geocode/search";

/** Longest address text the provider will search for. */
export const MAX_GEOCODE_TEXT_LENGTH = 200;

/** Optional label language accepted by address search callers. */
export const GeocodeLanguageSchema = z
  .enum(["en", "es", "pt", "fr", "sw", "ar", "zh"])
  .optional();

type SearchOutcome =
  | "success"
  | "empty"
  | "invalid"
  | "cancelled"
  | "timeout"
  | "quota"
  | "provider_failure";

type PrecisionHistogram = Partial<Record<GeocodePrecision, number>>;

function _getFailureOutcome(error: unknown): SearchOutcome {
  if (error instanceof GeoapifyCancellationError) {
    return "cancelled";
  }
  if (error instanceof AvaHTTPError) {
    switch (error.httpCode) {
      case BAD_REQUEST:
        return "invalid";
      case GATEWAY_TIMEOUT:
        return "timeout";
      case TOO_MANY_REQUESTS:
        return "quota";
    }
  }
  return "provider_failure";
}

function _countPrecision(
  candidates: readonly GeocodeCandidate[],
): PrecisionHistogram {
  const histogram: PrecisionHistogram = {};
  // Candidate normalization maps provider metadata to the closed precision set.
  candidates.forEach(({ precision = "unknown" }) => {
    histogram[precision] = (histogram[precision] ?? 0) + 1;
  });
  return histogram;
}

type SearchInput = Parameters<GeocoderProvider["search"]>[0];
type ProviderOptions = Readonly<{ apiKey: string; fetchFn: typeof fetch }>;

async function _searchCandidates({
  input,
  options,
  onAttempt,
}: {
  input: SearchInput;
  options: ProviderOptions;
  onAttempt: () => void;
}): Promise<GeocodeCandidate[]> {
  const trimmedText = input.text.trim();
  if (
    trimmedText === "" ||
    trimmedText.length > MAX_GEOCODE_TEXT_LENGTH ||
    !GeocodeLanguageSchema.safeParse(input.lang).success
  ) {
    throw new AvaHTTPError(
      "The address to search for is not valid.",
      BAD_REQUEST,
    );
  }
  const params = makeGeoapifySearchParamsFromGeocodeSearchInput(input);
  const url = new URL(GEOAPIFY_SEARCH_URL);
  url.search = params.toString();
  url.searchParams.set("apiKey", options.apiKey);
  const body = await fetchGeoapifyResults({
    fetchFn: options.fetchFn,
    url,
    signal: input.signal,
    onAttempt,
  });
  try {
    return makeGeocodeCandidatesFromGeoapifyResults(body);
  } catch {
    throw new AvaHTTPError(
      "The address search provider sent an unexpected response.",
      BAD_GATEWAY,
    );
  }
}

/**
 * The Geoapify (OpenStreetMap-based) `GeocoderProvider`. Its results may be
 * stored with OpenStreetMap attribution, which places need. Errors never
 * carry the searched text, because it can be an address. Empty text, or text
 * over `MAX_GEOCODE_TEXT_LENGTH`, or an unsupported label language throws a
 * 400. An unusable bias box falls back to worldwide search.
 */
export function createGeoapifyGeocoder(
  options: ProviderOptions,
): GeocoderProvider {
  return {
    search: async (input) => {
      const startedAt = performance.now();
      let attempts = 0;
      let candidates: GeocodeCandidate[] = [];
      let outcome: SearchOutcome = "provider_failure";
      try {
        candidates = await _searchCandidates({
          input,
          options,
          onAttempt: () => {
            attempts++;
          },
        });
        outcome = candidates.length ? "success" : "empty";
        return candidates;
      } catch (error) {
        outcome = _getFailureOutcome(error);
        throw error;
      } finally {
        try {
          console.log("Geocode search summary", {
            outcome,
            elapsedMs: Math.round(performance.now() - startedAt),
            attempts,
            precision: _countPrecision(candidates),
          });
        } catch {
          // Diagnostic failure must not replace the search result or error.
        }
      }
    },
  };
}
