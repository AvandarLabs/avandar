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
 * A beat's content as its renderer plays it. A held diagram is released on its
 * authored beat frame, or once the incoming overlap has finished if that is
 * later, so it never plays while a longer or slowed transition uncovers it.
 * Its camera waits as many frames more as the release does. Any other content
 * is returned as it is.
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
  return {
    ...content,
    camera: _delayCamera({
      camera: content.camera,
      frames: releasedAt - releaseAt,
    }),
    clock: { holdFrame, releaseAt: releasedAt },
  };
}
