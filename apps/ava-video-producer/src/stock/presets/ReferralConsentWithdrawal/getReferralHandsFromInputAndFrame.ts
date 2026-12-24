import { getHeldContactsFromInput } from "./getHeldContactsFromInput";
import { getPreparedContactPose } from "./getPreparedContactPose";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ReferralConsentWithdrawal.schema";

/**
 * The hands at work on a frame. `ReferralPeople` leaves out one resting arm of
 * a person for each of them.
 */
export function getReferralHandsFromInputAndFrame({
  input,
  frame,
  motion,
}: Readonly<{ input: Input; frame: number; motion: VideoMotion }>): {
  /** Whether the participant turns a slip. */
  isTurningSlip: boolean;
  /** How many contacts the worker has a hand on. */
  numHandledContacts: number;
} {
  return {
    isTurningSlip: frame >= 36 && frame < 60,
    numHandledContacts: getHeldContactsFromInput(input).filter(
      ({ permissionId }, order) => {
        return getPreparedContactPose({
          input,
          frame,
          motion,
          order,
          permissionId,
          // Which row a contact is in does not matter to its handling.
          index: 0,
        }).isHandling;
      },
    ).length,
  };
}
