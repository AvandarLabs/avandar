import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";

type CameraRoute = Extract<
  ContinuityBeat["content"],
  { kind: "stock" }
>["camera"];

/** A camera route that holds its first view for some frames more. */
function _delayCamera({
  camera,
  frames,
}: Readonly<{ camera: CameraRoute; frames: number }>): CameraRoute {
  if (!camera || frames === 0) {
    return camera;
  }
  const [first] = camera;
  return [
    first,
    ...camera.map((key) => {
      return { ...key, at: key.at + frames };
    }),
  ];
}
/**
 * A camera route whose moves inside an overlap of `frames` fit the `overlap`
 * that is left of it. Later moves only start sooner.
 */
function _hastenCamera({
  camera,
  frames,
  overlap,
}: Readonly<{
  camera: CameraRoute;
  frames: number;
  overlap: number;
}>): CameraRoute {
  return camera?.map((key) => {
    const at =
      key.at < frames
        ? Math.round((key.at * overlap) / frames)
        : key.at - (frames - overlap);
    return { ...key, at };
  });
}
/**
 * A beat's content as its renderer plays it. A held diagram is released on its
 * authored beat frame, or once the incoming overlap has finished if that is
 * later, so it never plays while a longer or slowed transition uncovers it.
 * Its camera waits as many frames more as the release does. Behind an aperture
 * that pauses, it also keeps up with an overlap that a motion speed shortens,
 * so a view that widens as the circle opens is as wide by the time it is open.
 * Any other content is returned as it is.
 */
export function getReleasedContentFromBeat({
  content,
  transition,
}: Readonly<
  Pick<ContinuityBeat, "content" | "transition">
>): ContinuityBeat["content"] {
  if (content.kind !== "stock" || !content.clock) {
    return content;
  }
  const overlap = MotionSettings.getMotionDuration({
    frames: transition.frames,
    options: transition.motion,
  });
  const { holdFrame, releaseAt } = content.clock;
  const releasedAt = Math.max(releaseAt, overlap);
  const { camera } = content;
  const { focus, frames } = transition;
  return {
    ...content,
    camera:
      focus && overlap < frames
        ? _hastenCamera({ camera, frames, overlap })
        : _delayCamera({ camera, frames: releasedAt - releaseAt }),
    clock: { holdFrame, releaseAt: releasedAt },
  };
}
