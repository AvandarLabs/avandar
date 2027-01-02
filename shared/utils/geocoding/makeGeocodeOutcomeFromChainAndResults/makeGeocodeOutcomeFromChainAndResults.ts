import { MIN_ADDRESS_LEVEL_CONFIDENCE } from "$/utils/geocoding/geocoding.constants.ts";
import { getGeocodePrecisionFromResultTypeAndLevel } from "$/utils/geocoding/getGeocodePrecisionFromResultTypeAndLevel/getGeocodePrecisionFromResultTypeAndLevel.ts";
import type {
  GeocodeLookupResult,
  ResolvedGeocodeAddress,
} from "$/utils/geocoding/geocodeResolution.types.ts";
import type {
  GeocodeChain,
  GeocodeChainLevel,
} from "$/utils/geocoding/geocoding.types.ts";

type GeocodeChainOutcome =
  | { kind: "resolved"; address: ResolvedGeocodeAddress }
  | { kind: "needsLookup"; text: string };

function _normalizeConfidence(
  confidence: number | undefined,
): number | undefined {
  if (
    confidence === undefined ||
    !Number.isFinite(confidence) ||
    confidence < 0 ||
    confidence > 1
  ) {
    return undefined;
  }

  return confidence;
}

function _isAcceptableMatch(options: {
  level: number;
  result: GeocodeLookupResult;
  normalizedConfidence: number | undefined;
}): boolean {
  const { level, result, normalizedConfidence } = options;
  if (!result.isFound) {
    return false;
  }

  const { latitude, longitude } = result;
  if (
    latitude === undefined ||
    longitude === undefined ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return false;
  }

  if (level === 0) {
    return (
      normalizedConfidence !== undefined &&
      normalizedConfidence >= MIN_ADDRESS_LEVEL_CONFIDENCE
    );
  }

  return true;
}

function _buildFoundAddress(options: {
  chain: Readonly<GeocodeChain>;
  level: number;
  result: GeocodeLookupResult;
  normalizedConfidence: number | undefined;
}): ResolvedGeocodeAddress {
  const { chain, level, result, normalizedConfidence } = options;
  return {
    addressKey: chain.addressKey,
    addressText: chain.addressText,
    status: "found",
    latitude: result.latitude,
    longitude: result.longitude,
    precision: getGeocodePrecisionFromResultTypeAndLevel({
      resultType: result.resultType,
      level,
    }),
    matchedLevel: level,
    matchedLabel: result.label,
    confidence: normalizedConfidence,
  };
}

function _buildNotFoundAddress(
  chain: Readonly<GeocodeChain>,
): ResolvedGeocodeAddress {
  return {
    addressKey: chain.addressKey,
    addressText: chain.addressText,
    status: "not_found",
    latitude: undefined,
    longitude: undefined,
    precision: undefined,
    matchedLevel: undefined,
    matchedLabel: undefined,
    confidence: undefined,
  };
}

function _decideLevelOutcome(options: {
  chain: Readonly<GeocodeChain>;
  level: GeocodeChainLevel;
  resultsByText: ReadonlyMap<string, GeocodeLookupResult>;
}): GeocodeChainOutcome | undefined {
  const { chain, level, resultsByText } = options;
  const result = resultsByText.get(level.text);
  if (result === undefined) {
    return { kind: "needsLookup", text: level.text };
  }

  const normalizedConfidence = _normalizeConfidence(result.confidence);
  if (
    !_isAcceptableMatch({
      level: level.level,
      result,
      normalizedConfidence,
    })
  ) {
    return undefined;
  }

  return {
    kind: "resolved",
    address: _buildFoundAddress({
      chain,
      level: level.level,
      result,
      normalizedConfidence,
    }),
  };
}

/**
 * Resolves a geocode fallback chain against the lookup results known so far.
 *
 * Returns either the next unanswered level text to look up, or the final
 * resolved address once a level matches or every level is exhausted. Use this
 * in both batch workers and single-address previews so matching rules stay
 * identical.
 */
export function makeGeocodeOutcomeFromChainAndResults(
  options: Readonly<{
    chain: Readonly<GeocodeChain>;
    resultsByText: ReadonlyMap<string, GeocodeLookupResult>;
  }>,
): GeocodeChainOutcome {
  const { chain, resultsByText } = options;

  const outcome = chain.levels.reduce<GeocodeChainOutcome | undefined>(
    (decided, level) => {
      if (decided !== undefined) {
        return decided;
      }
      return _decideLevelOutcome({ chain, level, resultsByText });
    },
    undefined,
  );

  if (outcome !== undefined) {
    return outcome;
  }

  return { kind: "resolved", address: _buildNotFoundAddress(chain) };
}
