import { Motion } from "../../../motion";
import { getRegistrationReferenceGeometry } from "./getRegistrationReferenceGeometry";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./CoordinateFrameRegistration.schema";
/** Data for RegisteredLandmark. */
type RegisteredLandmarkResult = {
  index: number;
  targetX: number;
  targetY: number;
  canvasX: number;
  canvasY: number;
};
type RegisteredLandmark = Input["landmarks"][number] & RegisteredLandmarkResult;
const REGISTER_AT = 53;
const REGISTER_FRAMES = 57;
/**
 * Transform coordinate representations while preserving landmark identities.
 */
export function makeRegisteredLandmarksFromInputAndFrame({
  input,
  frame,
  motion,
}: Readonly<{
  input: Input;
  frame: number;
  motion: Pick<VideoMotion, "ramp" | "scale" | "travel">;
}>): RegisteredLandmark[] {
  const progress = motion.ramp(
    frame,
    REGISTER_AT,
    motion.scale(REGISTER_FRAMES),
    motion.travel.easing,
  );
  return input.landmarks.map((point, index) => {
    const targetX = point.x * input.transform.scaleX + input.transform.offsetX;
    const targetY = point.y * input.transform.scaleY + input.transform.offsetY;
    const geometry = getRegistrationReferenceGeometry({
      ...point,
      index,
      targetX,
      targetY,
    });
    return {
      ...point,
      index,
      targetX,
      targetY,
      canvasX: Motion.mix({
        t: progress,
        from: geometry.source.x,
        to: geometry.target.x,
      }),
      canvasY: Motion.mix({
        t: progress,
        from: geometry.source.y,
        to: geometry.target.y,
      }),
    };
  });
}
