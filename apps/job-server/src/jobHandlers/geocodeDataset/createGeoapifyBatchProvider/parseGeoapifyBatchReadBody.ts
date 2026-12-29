import { hasContradictoryGeoapifyErrorFields } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/geoapifyBatchRequestHelpers";
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { isNonBlankGeocodeText } from "@job-server/jobHandlers/geocodeDataset/geocodeValidationHelpers/geocodeValidationHelpers";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";

/** Maximum number of candidates accepted inside one wrapped read item. */
export const MAX_READ_CANDIDATES_PER_ITEM = 50;

const RESULT_TYPE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function _isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _invalidReadError(): GeocodeBatchProviderError {
  return createGeocodeBatchProviderError({
    code: "geoapify_invalid_response",
    classification: "read_failed",
  });
}

function _isPendingPayload(body: unknown): boolean {
  return (
    _isPlainRecord(body) &&
    !hasContradictoryGeoapifyErrorFields(body) &&
    Object.hasOwn(body, "status") &&
    body.status === "pending" &&
    !Object.hasOwn(body, "results")
  );
}

function _parseCoordinatePair(
  record: Readonly<Record<string, unknown>>,
): { latitude: number; longitude: number } | undefined {
  if (!Object.hasOwn(record, "lat") || !Object.hasOwn(record, "lon")) {
    return undefined;
  }
  const lat = record.lat;
  const lon = record.lon;
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return undefined;
  }
  return {
    latitude: lat === 0 ? 0 : lat,
    longitude: lon === 0 ? 0 : lon,
  };
}

function _extractOptionalEvidence(record: Readonly<Record<string, unknown>>): {
  label: string | undefined;
  confidence: number | undefined;
  resultType: string | undefined;
} {
  const label =
    Object.hasOwn(record, "formatted") &&
    typeof record.formatted === "string" &&
    record.formatted.trim().length > 0
      ? record.formatted
      : undefined;
  const rawRank = Object.hasOwn(record, "rank") ? record.rank : undefined;
  const rawConfidence =
    _isPlainRecord(rawRank) && Object.hasOwn(rawRank, "confidence")
      ? rawRank.confidence
      : undefined;
  const confidence =
    typeof rawConfidence === "number" &&
    Number.isFinite(rawConfidence) &&
    rawConfidence >= 0 &&
    rawConfidence <= 1
      ? rawConfidence === 0
        ? 0
        : rawConfidence
      : undefined;
  const resultType =
    Object.hasOwn(record, "result_type") &&
    typeof record.result_type === "string" &&
    RESULT_TYPE_PATTERN.test(record.result_type)
      ? record.result_type
      : undefined;
  return { label, confidence, resultType };
}

function _hasValidFoundStatus(
  record: Readonly<Record<string, unknown>>,
): boolean {
  return (
    !Object.hasOwn(record, "status") ||
    record.status === undefined ||
    record.status === "ok" ||
    record.status === "found"
  );
}

function _parseFoundCandidate(
  options: Readonly<{
    text: string;
    candidate: Readonly<Record<string, unknown>>;
  }>,
): GeocodeLookupResult {
  if (!_hasValidFoundStatus(options.candidate)) {
    throw _invalidReadError();
  }
  const coordinates = _parseCoordinatePair(options.candidate);
  if (coordinates === undefined) {
    throw _invalidReadError();
  }
  const evidence = _extractOptionalEvidence(options.candidate);
  return {
    text: options.text,
    isFound: true,
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    label: evidence.label,
    confidence: evidence.confidence,
    resultType: evidence.resultType,
  };
}

function _parseWrappedItem(
  options: Readonly<{
    text: string;
    item: Readonly<Record<string, unknown>>;
  }>,
): GeocodeLookupResult {
  const { text, item } = options;
  if (
    !Array.isArray(item.results) ||
    item.results.length === 0 ||
    item.results.length > MAX_READ_CANDIDATES_PER_ITEM ||
    Object.hasOwn(item, "lat") ||
    Object.hasOwn(item, "lon") ||
    !_hasValidFoundStatus(item)
  ) {
    throw _invalidReadError();
  }
  const candidates = item.results.map((rawCandidate) => {
    if (
      !_isPlainRecord(rawCandidate) ||
      hasContradictoryGeoapifyErrorFields(rawCandidate)
    ) {
      throw _invalidReadError();
    }
    return _parseFoundCandidate({ text, candidate: rawCandidate });
  });
  return candidates[0]!;
}

function _parseFlatItem(
  options: Readonly<{
    text: string;
    item: Readonly<Record<string, unknown>>;
  }>,
): GeocodeLookupResult {
  const { text, item } = options;
  if (
    !Object.hasOwn(item, "lat") ||
    !Object.hasOwn(item, "lon") ||
    !_hasValidFoundStatus(item)
  ) {
    throw _invalidReadError();
  }
  return _parseFoundCandidate({ text, candidate: item });
}

function _parseReadItem(rawItem: unknown): GeocodeLookupResult {
  if (
    !_isPlainRecord(rawItem) ||
    hasContradictoryGeoapifyErrorFields(rawItem) ||
    !Object.hasOwn(rawItem, "query")
  ) {
    throw _invalidReadError();
  }
  const query = rawItem.query;
  if (
    !_isPlainRecord(query) ||
    !Object.hasOwn(query, "text") ||
    typeof query.text !== "string" ||
    !isNonBlankGeocodeText(query.text)
  ) {
    throw _invalidReadError();
  }
  const text = query.text;
  if (Object.hasOwn(rawItem, "results")) {
    return _parseWrappedItem({ text, item: rawItem });
  }
  return _parseFlatItem({ text, item: rawItem });
}

/**
 * Validates and converts a Geoapify batch read payload (HTTP 200 or 202) into
 * `GeocodeLookupResult[]`, or `undefined` when the batch is explicitly pending.
 *
 * Called exclusively by `createGeoapifyBatchProvider` to fail closed on
 * ambiguous, partial, or malformed provider wire payloads.
 */
export function parseGeoapifyBatchReadBody(
  options: Readonly<{ status: 200 | 202; body: unknown; maxItems: number }>,
): GeocodeLookupResult[] | undefined {
  if (options.status === 202) {
    if (_isPendingPayload(options.body)) {
      return undefined;
    }
    throw _invalidReadError();
  }
  if (_isPendingPayload(options.body)) {
    return undefined;
  }
  if (!Array.isArray(options.body) || options.body.length > options.maxItems) {
    throw _invalidReadError();
  }
  return options.body.map(_parseReadItem);
}
