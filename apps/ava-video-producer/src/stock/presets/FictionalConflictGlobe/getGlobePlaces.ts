import { projectGlobePoint } from "../../geography/projectGlobePoint/projectGlobePoint";
import type { Input } from "./FictionalConflictGlobe.schema";

/** The sphere on the stage. */
export const GLOBE = {
  /** Its center from the left edge. */
  x: 390,
  /** Its center from the top edge. */
  y: 285,
  /** The radius of its silhouette. */
  radius: 195,
};

/** Where a case stands in one view, and whether it faces the viewer. */
export type GlobePlace = { x: number; y: number; isFront: boolean };

/**
 * Projects every case once for one view. The marks, chips, rows and accents
 * of `FictionalConflictGlobe` all read these places.
 */
export function getGlobePlaces({
  incidents,
  longitude,
}: Readonly<{
  incidents: Input["incidents"];
  longitude: number;
}>): GlobePlace[] {
  return incidents.map((incident) => {
    const { x, y, visible } = projectGlobePoint({
      ...incident,
      centerLongitude: longitude,
      centerLatitude: 0,
      radius: GLOBE.radius,
    });
    return { x: GLOBE.x + x, y: GLOBE.y + y, isFront: visible };
  });
}
