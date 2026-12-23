import { hasBeatTitle } from "./validateBeatTitle";
import type { ContinuityBeat } from "./continuitySchema";
/** Check that a band, a pause and a title lane suit their transition. */
export function validateBodyTransition({
  beat: { transition },
  previousBeat,
  previousDepartsAt,
  issue,
}: Readonly<{
  beat: ContinuityBeat;
  previousBeat?: ContinuityBeat;
  /** Frame of the previous beat on which this beat's overlap starts. */
  previousDepartsAt: number;
  issue: (message: string) => void;
}>): void {
  const { kind, scope, band, focus, origin } = transition;
  if (band && kind !== "wipe") {
    issue("Only a wipe is covered by a band");
  }
  if (focus && kind !== "aperture") {
    issue("Only an aperture pauses on a subject");
  }
  if (focus && origin) {
    issue("An aperture opens on a subject or on a stage origin, not both");
  }
  if (focus && previousBeat && previousBeat.content.kind !== "stock") {
    issue("An aperture pauses on a subject of a diagram");
  }
  if (focus && focus.until <= focus.from) {
    issue("An aperture's pause must end after it starts");
  }
  if (focus?.ring && focus.ring.radius > focus.radius) {
    issue("An aperture's ring must fit inside the radius it holds");
  }
  if (focus?.ring && focus.ring.before > previousDepartsAt) {
    issue("An aperture's ring must be drawn within the previous beat");
  }
  if (
    scope === "body" &&
    previousBeat &&
    hasBeatTitle(previousBeat) &&
    previousBeat.titleClearBefore === undefined
  ) {
    issue("A body transition needs the previous beat to clear its title");
  }
}
