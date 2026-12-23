import { getOutlineExitDelay } from "./getOutlineExitDelay";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";

type Options = {
  beat: ContinuityBeat;
  previousBeat?: ContinuityBeat;
  /** Beat frame on which its outgoing overlap starts. */
  departsAt: number;
  issue: (message: string) => void;
};
/** Check that bounds that follow a camera sit on the diagram it frames. */
function _validateFollowedBounds({
  token: { anchor, followsCamera },
  content,
  issue,
}: Readonly<
  Pick<ContinuityBeat, "content"> &
    Pick<Options, "issue"> & {
      token: NonNullable<ContinuityBeat["token"]>;
    }
>): void {
  if (!followsCamera) {
    return;
  }
  if (content.kind !== "stock") {
    issue("Only a stock beat has a camera to follow");
  } else if (anchor.x + anchor.width > 960 || anchor.y + anchor.height > 600) {
    issue("Bounds that follow the camera must fit the 960 by 600 diagram");
  }
}
/**
 * Check a shared object's bounds, and that its own clocks fit between its
 * overlaps.
 */
export function validateBeatToken({
  beat,
  previousBeat,
  departsAt,
  issue,
}: Readonly<Options>): void {
  const { token, transition: incoming, content } = beat;
  if (!token) {
    return;
  }
  const { appearBefore, labelFadeOutBy = 0, outlineClearBy } = token;
  _validateFollowedBounds({ token, content, issue });
  if (appearBefore !== undefined) {
    if (previousBeat?.token?.label === token.label) {
      issue("An object carried in from the previous beat cannot appear late");
    }
    if (appearBefore > departsAt) {
      issue("An object cannot appear before its beat starts");
    }
  }
  if (outlineClearBy !== undefined) {
    if (token.appearance !== "outline") {
      issue("Only an outline can clear while its beat plays");
    }
    // Both sides move by the same frames when a slower speed stretches the
    // overlap, so comparing them at normal speed also orders them as played.
    if (outlineClearBy <= incoming.frames) {
      issue("An outline must land before it clears");
    }
  }
  const outlineClearAt = (outlineClearBy ?? 0) + getOutlineExitDelay(beat);
  if (Math.max(labelFadeOutBy, outlineClearAt) > beat.duration) {
    issue("A shared object must clear within its beat");
  }
}
