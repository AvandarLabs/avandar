import { propLte } from "@avandar/utils";
import { CameraTrack } from "../../motion-components/CameraTrack/CameraTrack";
import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";

type StockContent = Extract<ContinuityBeat["content"], { kind: "stock" }>;
type CameraRoute = StockContent["camera"];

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
 * A camera whose route up to `opening`, a frame its author timed it for, fits
 * the `overlap` that is played instead. Its views keep their place in the
 * opening, whatever its speed is. From then on its speed sets its moves, and
 * holds keep their length. The route is returned in played frames, so its
 * options no longer change its speed.
 */
function _fitCameraToOverlap({
  camera,
  cameraOptions,
  opening,
  overlap,
}: Readonly<{
  camera: NonNullable<CameraRoute>;
  cameraOptions: StockContent["cameraOptions"];
  opening: number;
  overlap: number;
}>): Pick<StockContent, "camera" | "cameraOptions"> {
  const inside = camera.filter(propLte("at", opening));
  const last = inside[inside.length - 1];
  const later = camera.slice(inside.length).map((key) => {
    return { ...key, at: key.at - opening };
  });
  const [, ...played] = CameraTrack.retime({
    keys: [{ ...last, at: 0 }, ...later],
    options: cameraOptions,
  });
  const fitted =
    opening === 0
      ? [last, { ...last, at: overlap }]
      : inside.map((key) => {
          return { ...key, at: Math.round((key.at * overlap) / opening) };
        });
  return {
    camera: [
      ...fitted,
      ...played.map((key, index) => {
        return { ...later[index], at: overlap + key.at };
      }),
    ],
    cameraOptions: { ...cameraOptions, speed: 1 },
  };
}
/**
 * A beat's content as its renderer plays it. A held diagram is released on its
 * authored beat frame, or once the incoming overlap has finished if that is
 * later, so it never plays while a longer or slowed transition uncovers it.
 * Its camera waits as many frames more as the release does. Behind an aperture
 * that pauses, what the camera does by the release fits the overlap instead,
 * at any speed of the transition and of the camera: a view that widens while
 * the circle opens is as wide by the time it is open. Any other content is
 * returned as it is.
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
  const { focus, frames, motion } = transition;
  const overlap = MotionSettings.getMotionDuration({ frames, options: motion });
  const { holdFrame, releaseAt } = content.clock;
  const clock = { holdFrame, releaseAt: Math.max(releaseAt, overlap) };
  const { camera, cameraOptions } = content;
  if (focus && camera) {
    const opening = Math.min(releaseAt, frames);
    return {
      ...content,
      ..._fitCameraToOverlap({ camera, cameraOptions, opening, overlap }),
      clock,
    };
  }
  return {
    ...content,
    camera: _delayCamera({ camera, frames: clock.releaseAt - releaseAt }),
    clock,
  };
}
