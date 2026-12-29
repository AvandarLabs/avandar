import { executeGeoapifyBatchRequest } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/executeGeoapifyBatchRequest";
import { hasContradictoryGeoapifyErrorFields } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/geoapifyBatchRequestHelpers";
import { parseGeoapifyBatchReadBody } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/parseGeoapifyBatchReadBody";
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider";
import { GeocodeInputValidation } from "@job-server/jobHandlers/geocodeDataset/GeocodeInputValidation/GeocodeInputValidation";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { CertifiedRefusalPredicate } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/geoapifyBatchRequestHelpers";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider";

/** Maximum number of address texts accepted in a single batch submission. */
export const MAX_GEOCODE_BATCH_SIZE = 1000;

/** Default per-request deadline covering both fetch and body reading. */
export const GEOAPIFY_BATCH_REQUEST_TIMEOUT_MS = 30_000;

/** Maximum UTF-8 byte length accepted for a batch submit response body. */
export const MAX_SUBMIT_RESPONSE_BYTES = 64 * 1024;

/** Maximum UTF-8 byte length accepted for a batch read response body. */
export const MAX_READ_RESPONSE_BYTES = 16 * 1024 * 1024;

const BATCH_ENDPOINT_SUFFIX = "/v1/batch/geocode/search";
const MAX_SET_TIMEOUT_MS = 2_147_483_647;
const TWO_LETTER_LOWERCASE_PATTERN = /^[a-z]{2}$/;

type CreateGeoapifyBatchProviderOptions = {
  apiKey: string;
  baseUrl: string;
  fetchFn?: typeof fetch;
  requestTimeoutMs?: number;
  maxSubmitResponseBytes?: number;
  maxReadResponseBytes?: number;
  isCertifiedRefusal?: CertifiedRefusalPredicate;
};

type ResolvedProviderConfig = {
  apiKey: string;
  baseUrl: string;
  fetchFn: typeof fetch;
  requestTimeoutMs: number;
  maxSubmitResponseBytes: number;
  maxReadResponseBytes: number;
  isCertifiedRefusal: CertifiedRefusalPredicate;
};

function _isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _buildBatchEndpointUrl(baseUrl: string): URL | undefined {
  if (
    baseUrl.length === 0 ||
    baseUrl.trim() !== baseUrl ||
    baseUrl.includes("?") ||
    baseUrl.includes("#")
  ) {
    return undefined;
  }
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    return undefined;
  }
  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.hostname.length === 0 ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== ""
  ) {
    return undefined;
  }
  const normalizedBasePath = parsed.pathname.replace(/\/+$/u, "");
  parsed.pathname = `${normalizedBasePath}${BATCH_ENDPOINT_SUFFIX}`;
  return parsed;
}

function _validateProviderConfig(
  options: Readonly<{
    config: ResolvedProviderConfig;
    classification: "not_dispatched" | "read_failed";
  }>,
): { apiKey: string; endpointUrl: URL } {
  const apiKey = options.config.apiKey.trim();
  const endpointUrl = _buildBatchEndpointUrl(options.config.baseUrl);
  const isValidTimeout =
    Number.isFinite(options.config.requestTimeoutMs) &&
    options.config.requestTimeoutMs > 0 &&
    options.config.requestTimeoutMs <= MAX_SET_TIMEOUT_MS;
  const isValidMaxSubmitBytes =
    Number.isSafeInteger(options.config.maxSubmitResponseBytes) &&
    options.config.maxSubmitResponseBytes > 0;
  const isValidMaxReadBytes =
    Number.isSafeInteger(options.config.maxReadResponseBytes) &&
    options.config.maxReadResponseBytes > 0;
  if (
    apiKey.length === 0 ||
    endpointUrl === undefined ||
    !isValidTimeout ||
    !isValidMaxSubmitBytes ||
    !isValidMaxReadBytes
  ) {
    throw createGeocodeBatchProviderError({
      code: "geoapify_not_dispatched",
      classification: options.classification,
    });
  }
  return { apiKey, endpointUrl };
}

function _validateSubmitInputs(
  options: Readonly<{
    texts: readonly string[];
    countryCode: string;
    language: string;
  }>,
): void {
  const hasInvalidText = options.texts.some((text) => {
    return (
      !GeocodeInputValidation.isNonBlankGeocodeText(text) ||
      !GeocodeInputValidation.isWithinGeocodeTextByteLimit(text)
    );
  });
  if (
    options.texts.length === 0 ||
    options.texts.length > MAX_GEOCODE_BATCH_SIZE ||
    hasInvalidText ||
    !TWO_LETTER_LOWERCASE_PATTERN.test(options.countryCode) ||
    !TWO_LETTER_LOWERCASE_PATTERN.test(options.language)
  ) {
    throw createGeocodeBatchProviderError({
      code: "geoapify_not_dispatched",
      classification: "not_dispatched",
    });
  }
}

function _parseSubmitBatchId(body: unknown): string {
  if (!_isPlainRecord(body) || !Object.hasOwn(body, "id")) {
    throw createGeocodeBatchProviderError({
      code: "geoapify_invalid_response",
      classification: "ambiguous",
    });
  }
  const hasValidStatus =
    !Object.hasOwn(body, "status") ||
    body.status === undefined ||
    body.status === "pending" ||
    body.status === "accepted";
  if (
    !GeocodeInputValidation.isValidGeocodeBatchId(body.id) ||
    hasContradictoryGeoapifyErrorFields(body) ||
    !hasValidStatus
  ) {
    throw createGeocodeBatchProviderError({
      code: "geoapify_invalid_response",
      classification: "ambiguous",
    });
  }
  return body.id;
}

async function _submitBatch(
  options: Readonly<{
    config: ResolvedProviderConfig;
    request: Parameters<GeocodeBatchProvider["submitBatch"]>[0];
  }>,
): Promise<{ batchId: string }> {
  const { config, request } = options;
  if (request.signal?.aborted) {
    throw createGeocodeBatchProviderError({
      code: "geoapify_aborted",
      classification: "not_dispatched",
    });
  }
  _validateSubmitInputs(request);
  const { apiKey, endpointUrl } = _validateProviderConfig({
    config,
    classification: "not_dispatched",
  });
  endpointUrl.searchParams.set("apiKey", apiKey);
  endpointUrl.searchParams.set("filter", `countrycode:${request.countryCode}`);
  endpointUrl.searchParams.set("lang", request.language);

  const response = await executeGeoapifyBatchRequest({
    url: endpointUrl,
    init: {
      method: "POST",
      body: JSON.stringify(request.texts),
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      redirect: "manual",
    },
    fetchFn: config.fetchFn,
    requestTimeoutMs: config.requestTimeoutMs,
    maxResponseBytes: config.maxSubmitResponseBytes,
    callerSignal: request.signal,
    postDispatchClassification: "ambiguous",
    isCertifiedRefusal: config.isCertifiedRefusal,
  });
  return { batchId: _parseSubmitBatchId(response.body) };
}

async function _readBatch(
  options: Readonly<{
    config: ResolvedProviderConfig;
    request: Parameters<GeocodeBatchProvider["readBatch"]>[0];
  }>,
): Promise<GeocodeLookupResult[] | undefined> {
  const { config, request } = options;
  if (request.signal?.aborted) {
    throw createGeocodeBatchProviderError({
      code: "geoapify_aborted",
      classification: "read_failed",
    });
  }
  if (!GeocodeInputValidation.isValidGeocodeBatchId(request.batchId)) {
    throw createGeocodeBatchProviderError({
      code: "geoapify_not_dispatched",
      classification: "read_failed",
    });
  }
  const { apiKey, endpointUrl } = _validateProviderConfig({
    config,
    classification: "read_failed",
  });
  endpointUrl.searchParams.set("id", request.batchId);
  endpointUrl.searchParams.set("format", "json");
  endpointUrl.searchParams.set("apiKey", apiKey);

  const response = await executeGeoapifyBatchRequest({
    url: endpointUrl,
    init: {
      method: "GET",
      headers: { accept: "application/json" },
      redirect: "manual",
    },
    fetchFn: config.fetchFn,
    requestTimeoutMs: config.requestTimeoutMs,
    maxResponseBytes: config.maxReadResponseBytes,
    callerSignal: request.signal,
    postDispatchClassification: "read_failed",
  });
  return parseGeoapifyBatchReadBody({
    status: response.status,
    body: response.body,
    maxItems: MAX_GEOCODE_BATCH_SIZE,
  });
}

/**
 * Creates a Geoapify batch geocoding adapter for dataset geocoding workers.
 *
 * Enforces single-dispatch submission discipline, bounded per-request
 * deadlines across fetch and body reading, strict response validation, and
 * sanitized error reporting without leaking credentials, URLs, or addresses.
 */
export function createGeoapifyBatchProvider(
  options: Readonly<CreateGeoapifyBatchProviderOptions>,
): GeocodeBatchProvider {
  const config: ResolvedProviderConfig = {
    apiKey: options.apiKey,
    baseUrl: options.baseUrl,
    fetchFn: options.fetchFn ?? fetch,
    requestTimeoutMs:
      options.requestTimeoutMs ?? GEOAPIFY_BATCH_REQUEST_TIMEOUT_MS,
    maxSubmitResponseBytes:
      options.maxSubmitResponseBytes ?? MAX_SUBMIT_RESPONSE_BYTES,
    maxReadResponseBytes:
      options.maxReadResponseBytes ?? MAX_READ_RESPONSE_BYTES,
    isCertifiedRefusal:
      options.isCertifiedRefusal ??
      (() => {
        return false;
      }),
  };
  return {
    submitBatch: (request) => {
      return _submitBatch({ config, request });
    },
    readBatch: (request) => {
      return _readBatch({ config, request });
    },
  };
}
