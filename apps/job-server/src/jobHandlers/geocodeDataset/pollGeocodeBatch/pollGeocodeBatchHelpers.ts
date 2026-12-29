import { GeocodeInputValidation } from "@job-server/jobHandlers/geocodeDataset/GeocodeInputValidation/GeocodeInputValidation";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeBatchRecord } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const MAX_SET_TIMEOUT_MS = 2_147_483_647;
const RESULT_TYPE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function _isValidFoundResult(result: Readonly<GeocodeLookupResult>): boolean {
  const { latitude, longitude, label, confidence, resultType } = result;
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return false;
  }
  if (label !== undefined && typeof label !== "string") {
    return false;
  }
  if (
    confidence !== undefined &&
    (typeof confidence !== "number" ||
      !Number.isFinite(confidence) ||
      confidence < 0 ||
      confidence > 1)
  ) {
    return false;
  }
  return (
    resultType === undefined ||
    (typeof resultType === "string" && RESULT_TYPE_PATTERN.test(resultType))
  );
}

function _isValidLookupResult(result: Readonly<GeocodeLookupResult>): boolean {
  if (typeof result !== "object" || result === null || Array.isArray(result)) {
    return false;
  }
  if (typeof result.text !== "string" || typeof result.isFound !== "boolean") {
    return false;
  }
  if (result.isFound) {
    return _isValidFoundResult(result);
  }
  return (
    result.latitude === undefined &&
    result.longitude === undefined &&
    result.label === undefined &&
    result.confidence === undefined &&
    result.resultType === undefined
  );
}

/**
 * Verifies exact 1:1 correspondence between provider batch results and saved
 * batch texts, independent of order, while rejecting corrupt found entries and
 * ambiguous no-match records.
 *
 * Called exclusively by `pollGeocodeBatch`.
 */
export function isValidGeocodeBatchResults(
  options: Readonly<{
    results: readonly GeocodeLookupResult[];
    expectedTexts: ReadonlySet<string>;
  }>,
): boolean {
  const { results, expectedTexts } = options;
  if (!Array.isArray(results) || results.length !== expectedTexts.size) {
    return false;
  }
  const seenTexts = new Set<string>();
  const allEntriesValid = results.every((entry) => {
    if (
      !_isValidLookupResult(entry) ||
      !expectedTexts.has(entry.text) ||
      seenTexts.has(entry.text)
    ) {
      return false;
    }
    seenTexts.add(entry.text);
    return true;
  });
  return allEntriesValid && seenTexts.size === expectedTexts.size;
}

/**
 * Checks that a persisted batch record has a valid provider batch ID and a
 * non-empty list of unique nonblank texts before polling begins.
 *
 * Called exclusively by `pollGeocodeBatch`.
 */
export function isValidGeocodeBatchRecord(
  options: Readonly<{
    batch: Readonly<GeocodeBatchRecord>;
    expectedTexts: ReadonlySet<string>;
  }>,
): boolean {
  const { batch, expectedTexts } = options;
  if (
    !GeocodeInputValidation.isValidGeocodeBatchId(batch.batchId) ||
    batch.texts.length === 0 ||
    expectedTexts.size !== batch.texts.length
  ) {
    return false;
  }
  return batch.texts.every(GeocodeInputValidation.isNonBlankGeocodeText);
}

function _isTimerBudgetExhausted(
  options: Readonly<{
    remainingBudget: number;
    deadlineMs: number;
    now: () => number;
  }>,
): boolean {
  const clockRemaining = options.deadlineMs - options.now();
  return (
    options.remainingBudget <= 0 ||
    !Number.isFinite(clockRemaining) ||
    clockRemaining <= 0
  );
}

/**
 * Arms a timer that aborts `pollDeadlineController` once `remainingMs` elapses,
 * chunking delays beyond the 32-bit `setTimeout` ceiling. Returns a cleanup
 * function that cancels any pending timer.
 *
 * Called exclusively by `pollGeocodeBatch`.
 */
export function armGeocodePollDeadlineTimer(
  options: Readonly<{
    remainingMs: number;
    deadlineMs: number;
    now: () => number;
    pollDeadlineController: AbortController;
  }>,
): () => void {
  const { deadlineMs, now, pollDeadlineController } = options;
  if (!Number.isFinite(options.remainingMs) || options.remainingMs <= 0) {
    pollDeadlineController.abort();
    return () => {};
  }
  let isCleared = false;
  let remainingBudget = options.remainingMs;
  let timerId: ReturnType<typeof setTimeout> | undefined;
  const scheduleNext = () => {
    if (isCleared || pollDeadlineController.signal.aborted) {
      return;
    }
    const delayMs = Math.min(remainingBudget, MAX_SET_TIMEOUT_MS);
    timerId = setTimeout(() => {
      timerId = undefined;
      if (isCleared) {
        return;
      }
      remainingBudget -= delayMs;
      if (_isTimerBudgetExhausted({ remainingBudget, deadlineMs, now })) {
        pollDeadlineController.abort();
        return;
      }
      scheduleNext();
    }, delayMs);
  };
  scheduleNext();
  return () => {
    isCleared = true;
    clearTimeout(timerId);
  };
}
