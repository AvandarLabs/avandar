/** Recognizes the empty config marker when opening a page without its draft. */
export function isNewFormatConfig(config: unknown): boolean {
  let value = config;
  if (typeof config === "string") {
    try {
      value = JSON.parse(config) as unknown;
    } catch {
      return false;
    }
  }
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 0
  );
}
