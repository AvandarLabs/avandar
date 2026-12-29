import { hasBeatTitle } from "./beatTitleHelpers";
import type { ContinuityBeat } from "./continuitySchema";
/** Check that a title that is held is the one that already stands there. */
function _validateHeldTitle({
  beat,
  previousBeat,
  issue,
}: Readonly<{
  beat: ContinuityBeat;
  previousBeat?: ContinuityBeat;
  issue: (message: string) => void;
}>): void {
  const { scope, titleFrom } = beat.transition;
  if (scope !== "body") {
    issue("Only a transition that moves the diagrams alone holds a title");
  }
  if (
    !previousBeat ||
    !hasBeatTitle(beat) ||
    !hasBeatTitle(previousBeat) ||
    previousBeat.title !== beat.title ||
    previousBeat.subtitle !== beat.subtitle
  ) {
    issue("A held title needs two beats with the same title and subtitle");
  }
  if (titleFrom !== undefined || previousBeat?.titleClearBefore !== undefined) {
    issue("A held title neither clears nor appears");
  }
}
/** Check that a pause has one subject and stays within its diagram and beat. */
function _validateFocus({
  transition: { kind, focus, origin },
  previousBeat,
  previousDepartsAt,
  issue,
}: Readonly<{
  transition: ContinuityBeat["transition"];
  previousBeat?: ContinuityBeat;
  previousDepartsAt: number;
  issue: (message: string) => void;
}>): void {
  if (!focus) {
    return;
  }
  if (kind !== "aperture") {
    issue("Only an aperture pauses on a subject");
  }
  if (origin) {
    issue("An aperture opens on a subject or on a stage origin, not both");
  }
  if (previousBeat && previousBeat.content.kind !== "stock") {
    issue("An aperture pauses on a subject of a diagram");
  }
  if (focus.until <= focus.from) {
    issue("An aperture's pause must end after it starts");
  }
  if (focus.ring && focus.ring.radius > focus.radius) {
    issue("An aperture's ring must fit inside the radius it holds");
  }
  if (focus.ring && focus.ring.before > previousDepartsAt) {
    issue("An aperture's ring must be drawn within the previous beat");
  }
}

/** Check that a band, a pause and a title lane suit their transition. */
export function validateBodyTransition({
  beat,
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
  const { transition } = beat;
  const { kind, scope, band, title, ink, blurWindow } = transition;
  if (band && kind !== "wipe") {
    issue("Only a wipe is covered by a band");
  }
  _validateFocus({ transition, previousBeat, previousDepartsAt, issue });
  if (blurWindow !== undefined && kind !== "spatial") {
    issue("Only a spatial move has a blur to limit");
  }
  if (ink && kind === "cut") {
    issue("Words need an overlap to change in");
  }
  if (previousBeat && scope && kind === "cut") {
    issue("A cut has no overlap for a still title");
  }
  if (title === "held") {
    _validateHeldTitle({ beat, previousBeat, issue });
  } else if (
    scope === "body" &&
    previousBeat &&
    hasBeatTitle(previousBeat) &&
    previousBeat.titleClearBefore === undefined
  ) {
    issue("A body transition needs the previous beat to clear its title");
  }
}
