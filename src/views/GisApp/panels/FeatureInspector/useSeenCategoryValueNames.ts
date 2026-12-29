import { useState } from "react";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

/**
 * Every computed category property the map's layers have used while the
 * calling component is mounted.
 *
 * An open drawer keeps the features it was opened with. After their layer is
 * recolored or deselected, the map no longer reports the name those features
 * still carry, so hiding only the current names would reveal it.
 *
 * @param categoryValueNames The current name for each layer that has one.
 * @returns The current names and all earlier ones.
 */
export function useSeenCategoryValueNames(
  categoryValueNames: ReadonlyMap<MapLayer.Id, string>,
): ReadonlySet<string> {
  const [seenNames, setSeenNames] = useState<ReadonlySet<string>>(() => {
    return new Set(categoryValueNames.values());
  });
  const newNames = [...categoryValueNames.values()].filter((name) => {
    return !seenNames.has(name);
  });
  if (newNames.length > 0) {
    // Setting state while rendering makes React render again with the new
    // names before anything is drawn.
    setSeenNames(new Set([...seenNames, ...newNames]));
  }
  return seenNames;
}
