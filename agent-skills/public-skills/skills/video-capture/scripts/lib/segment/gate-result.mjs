/** Thrown when a gate finds the app in a state the captions do not claim. */
export class GateError extends Error {
  constructor(label, detail) {
    super(`Gate "${label}" failed${detail ? `: ${detail}` : ""}`);
    this.name = "GateError";
  }
}

/**
 * Normalizes what a scene's gate check returned to `{ ok, detail }`, for
 * `shot.gate()`. Only a strict `true` passes, so a truthy value such as the
 * string "false" cannot let a false claim into the video.
 */
export function makeGateResultFromCheckValue(checkValue) {
  if (checkValue !== null && typeof checkValue === "object") {
    return { ok: checkValue.ok === true, detail: checkValue.detail ?? null };
  }
  return { ok: checkValue === true, detail: null };
}
