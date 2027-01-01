import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import {
  BAD_GATEWAY,
  BAD_REQUEST,
  GATEWAY_TIMEOUT,
  SERVICE_UNAVAILABLE,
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

const DEFAULT_GEOAPIFY_BASE_URL = "https://api.geoapify.com";
const GEOAPIFY_SEARCH_PATH = "/v1/geocode/search";
const AUTHORITY_CREDENTIALS_PATTERN = /^https?:\/\/[^/]*@/i;
const WHITESPACE_PATTERN = /\s/;

/** Longest address text the provider will search for. */
export const MAX_GEOCODE_TEXT_LENGTH = 200;

/** Optional label language accepted by address search callers. */
export const GeocodeLanguageSchema = z
  .enum(["en", "es", "pt", "fr", "sw", "ar", "zh"])
  .optional();

/** Optional lowercase two-letter country code for hard address filtering. */
export const GeocodeCountryCodeSchema = z
  .string()
  .regex(/^[a-z]{2}$/)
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
type ProviderOptions = {
  apiKey: string;
  baseUrl?: string;
  fetchFn: typeof fetch;
};

function _buildSearchEndpointUrl(baseUrl: string): URL {
  if (
    baseUrl.length === 0 ||
    baseUrl.includes("?") ||
    baseUrl.includes("#") ||
    WHITESPACE_PATTERN.test(baseUrl) ||
    AUTHORITY_CREDENTIALS_PATTERN.test(baseUrl)
  ) {
    throw new AvaHTTPError(
      "Address search is not configured.",
      SERVICE_UNAVAILABLE,
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new AvaHTTPError(
      "Address search is not configured.",
      SERVICE_UNAVAILABLE,
    );
  }
  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.hostname.length === 0 ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== ""
  ) {
    throw new AvaHTTPError(
      "Address search is not configured.",
      SERVICE_UNAVAILABLE,
    );
  }
  const normalizedBasePath = parsed.pathname.replace(/\/+$/u, "");
  parsed.pathname = `${normalizedBasePath}${GEOAPIFY_SEARCH_PATH}`;
  return parsed;
}

async function _searchCandidates({
  input,
  options,
  endpointUrl,
  onAttempt,
}: {
  input: SearchInput;
  options: Readonly<ProviderOptions>;
  endpointUrl: URL;
  onAttempt: () => void;
}): Promise<GeocodeCandidate[]> {
  const trimmedText = input.text.trim();
  if (
    trimmedText === "" ||
    trimmedText.length > MAX_GEOCODE_TEXT_LENGTH ||
    !GeocodeLanguageSchema.safeParse(input.lang).success ||
    !GeocodeCountryCodeSchema.safeParse(input.countryCode).success
  ) {
    throw new AvaHTTPError(
      "The address to search for is not valid.",
      BAD_REQUEST,
    );
  }
  const params = makeGeoapifySearchParamsFromGeocodeSearchInput(input);
  const url = new URL(endpointUrl);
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
 * carry the searched text, because it can be an address. Empty text, text
 * over `MAX_GEOCODE_TEXT_LENGTH`, an unsupported label language or an invalid
 * country code throws a 400. An unusable bias box falls back to worldwide
 * search. Invalid `baseUrl` configuration throws a 503.
 */
export function createGeoapifyGeocoder(
  options: Readonly<ProviderOptions>,
): GeocoderProvider {
  const endpointUrl = _buildSearchEndpointUrl(
    options.baseUrl ?? DEFAULT_GEOAPIFY_BASE_URL,
  );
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
          endpointUrl,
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
