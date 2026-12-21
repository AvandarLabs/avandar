/**
 * Extracts a trimmed, non-empty message string from an unknown thrown value.
 *
 * Use when surfacing raw error details in notifications or inline alerts, for
 * example after a failed dataset save.
 */
export function getMessageFromError(error: unknown): string | undefined {
  if (error instanceof Error) {
    const trimmed = error.message.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    const trimmed = error.message.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  return undefined;
}
