/**
 * Creates the `AbortError` that ends a canceled data agent turn. Throw it
 * when the turn's abort signal has fired, so callers recognize the failure
 * as a cancellation.
 */
export function createAbortError(): Error {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
}
