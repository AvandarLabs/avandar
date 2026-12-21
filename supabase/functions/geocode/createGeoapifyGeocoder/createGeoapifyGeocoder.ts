import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import {
  BAD_GATEWAY,
  BAD_REQUEST,
  GATEWAY_TIMEOUT,
} from "@sbfn/_shared/httpCodes.ts";
import {
  buildGeoapifySearchParams,
  MAX_CANDIDATES,
} from "@sbfn/geocode/createGeoapifyGeocoder/buildGeoapifySearchParams.ts";
import { z } from "zod";
import type {
  GeocodeCandidate,
  GeocoderProvider,
} from "@sbfn/geocode/GeocoderProvider.types.ts";

const GEOAPIFY_SEARCH_URL = "https://api.geoapify.com/v1/geocode/search";
const REQUEST_TIMEOUT_MS = 5000;

/** Longest address text the provider will search for. */
export const MAX_GEOCODE_TEXT_LENGTH = 200;

/** Optional label language accepted by address search callers. */
export const GeocodeLanguageSchema = z
  .enum(["en", "es", "pt", "fr", "sw", "ar", "zh"])
  .optional();

const GeoapifyResponseSchema = z.object({
  results: z
    .array(
      z.object({
        formatted: z.string(),
        lat: z.number(),
        lon: z.number(),
        rank: z.object({ confidence: z.number().optional() }).optional(),
      }),
    )
    .default([]),
});

async function _fetchJson({
  fetchFn,
  url,
}: {
  fetchFn: typeof fetch;
  url: URL;
}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (caught) {
    const isTimeout =
      (caught as { name?: unknown } | null)?.name === "TimeoutError";
    throw isTimeout
      ? new AvaHTTPError(
          "The address search provider timed out.",
          GATEWAY_TIMEOUT,
        )
      : new AvaHTTPError(
          "The address search provider could not be reached.",
          BAD_GATEWAY,
        );
  }
  if (!response.ok) {
    throw new AvaHTTPError(
      `The address search provider answered ${response.status}.`,
      BAD_GATEWAY,
    );
  }
  try {
    return await response.json();
  } catch {
    throw new AvaHTTPError(
      "The address search provider sent an unexpected response.",
      BAD_GATEWAY,
    );
  }
}

function _toCandidate(
  result: z.infer<typeof GeoapifyResponseSchema>["results"][number],
): GeocodeCandidate {
  return {
    label: result.formatted,
    latitude: result.lat,
    longitude: result.lon,
    confidence: result.rank?.confidence ?? 0,
  };
}

/**
 * The Geoapify (OpenStreetMap-based) `GeocoderProvider`. Its results may be
 * stored with OpenStreetMap attribution, which places need. Errors never
 * carry the searched text, because it can be an address. Empty text, or text
 * over `MAX_GEOCODE_TEXT_LENGTH`, or an unsupported label language throws a
 * 400. An unusable bias box falls back to worldwide search.
 */
export function createGeoapifyGeocoder(
  options: Readonly<{ apiKey: string; fetchFn: typeof fetch }>,
): GeocoderProvider {
  return {
    search: async (input) => {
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
      const params = buildGeoapifySearchParams(input);
      const url = new URL(GEOAPIFY_SEARCH_URL);
      url.search = params.toString();
      url.searchParams.set("apiKey", options.apiKey);
      const body = await _fetchJson({
        fetchFn: options.fetchFn,
        url,
      });
      const parsed = GeoapifyResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new AvaHTTPError(
          "The address search provider sent an unexpected response.",
          BAD_GATEWAY,
        );
      }
      return parsed.data.results.slice(0, MAX_CANDIDATES).map(_toCandidate);
    },
  };
}
