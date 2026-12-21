import { Motion } from "../../../motion";
import { getConsentTurnFromPermissionsAndFrame } from "./getConsentTurnFromPermissionsAndFrame";
import { referralConsentWithdrawalContract } from "./ReferralConsentWithdrawal.contract";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ReferralConsentWithdrawal.schema";

type Options = {
  frame: number;
  index: number;
  order: number;
  input: Input;
  permissionId: string;
  motion: VideoMotion;
};

/** Visual states that PreparedContact may paint on the card. */
export type ContactStatus = "held" | "withdrawn" | "permitted";

/** Pose shared by PreparedContact's drawing and ContactCard's fit witnesses. */
export type ContactPose = {
  x: number;
  y: number;
  isHeld: boolean;
  isHandling: boolean;
  status: ContactStatus;
};

/** Gets the moving card and its current caption for PreparedContact. */
export function getPreparedContactPose({
  frame,
  index,
  order,
  input,
  permissionId,
  motion,
}: Readonly<Options>): ContactPose {
  const startsAt = 60 + order * motion.scaleStagger(16);
  const progress =
    order < 0
      ? 0
      : motion.ramp(frame, startsAt, motion.scale(16), motion.entrance.easing);
  const turn = getConsentTurnFromPermissionsAndFrame({
    frame,
    permissions: input.permissions,
    permissionId,
    motion,
  });
  const isHeld = progress === 1;
  return {
    x: Motion.mix({ t: progress, from: 520, to: 560 }),
    y: 194 + index * 102 - 20 * Math.sin(progress * Math.PI),
    isHeld,
    isHandling: order >= 0 && frame >= startsAt && frame <= startsAt + 16,
    status: turn > 0.5 ? (isHeld ? "held" : "withdrawn") : "permitted",
  };
}

function _getTranslationExtrema(poses: readonly ContactPose[]): ContactPose[] {
  const axes = ["x", "y"] as const;
  const extrema = axes.flatMap((axis) => {
    return poses.reduce(
      ([lowest, highest], pose) => {
        return [
          pose[axis] < lowest[axis] ? pose : lowest,
          pose[axis] > highest[axis] ? pose : highest,
        ];
      },
      [poses[0], poses[0]],
    );
  });
  return [...new Set(extrema)];
}

/**
 * Supplies ContactCard with the real poses that can reach a canvas edge for
 * each reachable caption. The text and the rounded box translate together.
 */
export function getContactStatusWitnesses(
  options: Readonly<Omit<Options, "frame">>,
): ContactPose[] {
  if (options.order < 0) {
    return [];
  }
  const frames = Array.from(
    { length: referralConsentWithdrawalContract.loopFrames },
    (_, frame) => {
      return getPreparedContactPose({ ...options, frame });
    },
  );
  return [
    ...new Set(
      frames.map(({ status }) => {
        return status;
      }),
    ),
  ].flatMap((status) => {
    const poses = frames.filter((pose) => {
      return pose.status === status;
    });
    return _getTranslationExtrema(poses);
  });
}
