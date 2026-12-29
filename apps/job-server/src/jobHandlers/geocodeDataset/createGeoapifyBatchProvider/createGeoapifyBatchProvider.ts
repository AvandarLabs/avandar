import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { executeGeoapifyBatchRequest } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/executeGeoapifyBatchRequest";
import { parseGeoapifyBatchReadBody } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/parseGeoapifyBatchReadBody";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type { CertifiedRefusalPredicate } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/geoapifyBatchRequestHelpers";

/** Maximum number of address texts accepted in a single batch submission. */
export const MAX_GEOCODE_BATCH_SIZE = 1000;

/** Default per-request deadline covering both fetch and body reading. */
export const GEOAPIFY_BATCH_REQUEST_TIMEOUT_MS = 30_000;

const BATCH_ENDPOINT_SUFFIX = "/v1/batch/geocode/search";
const MAX_BATCH_ID_LENGTH = 256;
const MAX_SET_TIMEOUT_MS = 2_147_483_647;
const TWO_LETTER_LOWERCASE_PATTERN = /^[a-z]{2}$/;
const PRINTABLE_ASCII_PATTERN = /^[!-~]+$/;
const FORBIDDEN_BATCH_ID_CHARS = /[/?#\\]/;
const URI_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/;

type CreateGeoapifyBatchProviderOptions = {
  apiKey: string;
  baseUrl: string;
  fetchFn?: typeof fetch;
  requestTimeoutMs?: number;
  isCertifiedRefusal?: CertifiedRefusalPredicate;
};

type ResolvedProviderConfig = {
  apiKey: string;
  baseUrl: string;
  fetchFn: typeof fetch;
  requestTimeoutMs: number;
  isCertifiedRefusal: CertifiedRefusalPredicate;
};

function _isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _isValidBatchId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= MAX_BATCH_ID_LENGTH &&
    value.trim() === value &&
    PRINTABLE_ASCII_PATTERN.test(value) &&
    !FORBIDDEN_BATCH_ID_CHARS.test(value) &&
    !URI_SCHEME_PATTERN.test(value) &&
    !value.includes("://")
  );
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
  if (apiKey.length === 0 || endpointUrl === undefined || !isValidTimeout) {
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
  const hasBlankText = options.texts.some((text) => {
    return text.trim().length === 0;
  });
  if (
    options.texts.length === 0 ||
    options.texts.length > MAX_GEOCODE_BATCH_SIZE ||
    hasBlankText ||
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
  if (!_isValidBatchId(body.id)) {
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
  if (!_isValidBatchId(request.batchId)) {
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
    callerSignal: request.signal,
    postDispatchClassification: "read_failed",
  });
  return parseGeoapifyBatchReadBody(response);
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
