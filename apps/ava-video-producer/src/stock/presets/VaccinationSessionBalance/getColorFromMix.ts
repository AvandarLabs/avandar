import { Motion } from "../../../motion";

/**
 * A theme color part way between two others. Returns either end unchanged,
 * so a settled shape is painted with the plain theme color.
 *
 * `DoseToken` uses it as a unit leaves the carrier and as a lost unit enters
 * its tray, and `SessionFurniture` for the loss tray's border.
 */
export function getColorFromMix({
  t,
  from,
  to,
}: Readonly<{ t: number; from: string; to: string }>): string {
  if (t <= 0) {
    return from;
  }
  return t >= 1 ? to : Motion.mixToken({ t, from, to });
}
