import { makeGeocodeOutcomeFromChainAndResults } from "$/utils/geocoding/makeGeocodeOutcomeFromChainAndResults/makeGeocodeOutcomeFromChainAndResults";
import { firstLookupText } from "@/views/DataManagerApp/FindLocationsModal/chainLookups/chainLookups";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type {
  GeocodeChain,
  GeocodePrecision,
} from "$/utils/geocoding/geocoding.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";

type MatchedPreview = {
  kind: "matched";
  addressKey: string;
  sampleText: string;
  label: string;
  precision: GeocodePrecision;
  latitude: number;
  longitude: number;
};

/**
 * One sample address on the "Preview" page and how its first lookup went:
 * matched at a point, too weak so the run will also look up the wider area,
 * or with no match at all. The page lists these and pins the matched ones.
 */
export type PreviewResult =
  | MatchedPreview
  | {
      kind: "needsWiderArea" | "notFound";
      addressKey: string;
      sampleText: string;
    };

function _makeLookupResult(options: {
  text: string;
  candidate: Readonly<GeocodeCandidate> | undefined;
}): GeocodeLookupResult {
  const { text, candidate } = options;
  return {
    text,
    isFound: candidate !== undefined,
    latitude: candidate?.latitude,
    longitude: candidate?.longitude,
    label: candidate?.label,
    // A candidate with no score reports 0, which would read as a real score.
    confidence:
      candidate?.hasConfidence === false ? undefined : candidate?.confidence,
    resultType: candidate?.resultType,
  };
}

/**
 * Rates one sample's first lookup with the same rules a run uses, so the
 * "Preview" page shows what the run will store. Pass the search's top
 * candidate, or undefined when it found none.
 */
export function buildPreviewResult(
  options: Readonly<{
    chain: Readonly<GeocodeChain>;
    topCandidate: Readonly<GeocodeCandidate> | undefined;
  }>,
): PreviewResult {
  const { chain, topCandidate } = options;
  const { addressKey } = chain;
  const sampleText = firstLookupText(chain);
  const outcome = makeGeocodeOutcomeFromChainAndResults({
    chain,
    resultsByText: new Map([
      [
        sampleText,
        _makeLookupResult({ text: sampleText, candidate: topCandidate }),
      ],
    ]),
  });
  if (outcome.kind === "needsLookup") {
    return { kind: "needsWiderArea", addressKey, sampleText };
  }
  const { latitude, longitude, matchedLabel, precision } = outcome.address;
  if (
    precision === undefined ||
    latitude === undefined ||
    longitude === undefined
  ) {
    return { kind: "notFound", addressKey, sampleText };
  }
  return {
    kind: "matched",
    addressKey,
    sampleText,
    label: matchedLabel ?? sampleText,
    precision,
    latitude,
    longitude,
  };
}
