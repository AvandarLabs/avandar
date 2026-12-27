import type { Json } from "$/types/database.types";

/** The display label in a sample's settings, if one was provided. */
export function getSampleGadgetLabel(settings: Json): string | undefined {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    return undefined;
  }
  const { label } = settings;
  return typeof label === "string" ? label.trim() || undefined : undefined;
}
