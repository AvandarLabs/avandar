import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getExpiringLeaseTextSlots } from "./getExpiringLeaseTextSlots/getExpiringLeaseTextSlots";
import { getSocketPointFromIndex } from "./getSocketPointFromIndex";
import { EXPIRY_CUE } from "./leaseShape";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ExpiringLease.schema";

type Options = {
  frame: number;
  accent: string;
  input: Input;
};

type LeaseToken = {
  cx: number;
  cy: number;
  r: number;
  fill: string;
  opacity: number;
};

type LeaseSceneState = {
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  holder: ReturnType<typeof getSocketPointFromIndex>;
  token: LeaseToken;
  slots: TextSlot[];
};

/** Frames the token takes to return to the dock. */
const RETURN_FRAMES = 28;

/**
 * Samples the lease token state, theme handles, and checked text slots for
 * `ExpiringLease`.
 */
export function useLeaseScene({
  frame,
  accent,
  input,
}: Readonly<Options>): LeaseSceneState {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const holderIndex = input.participants.findIndex(
    propEq("id", input.holderId),
  );
  const holder = getSocketPointFromIndex({
    index: holderIndex,
    numParticipants: input.participants.length,
  });
  const returning = Motion.ramp({
    frame,
    at: EXPIRY_CUE,
    dur: motion.scale(RETURN_FRAMES),
    easing: motion.travel.easing,
  });
  return {
    theme,
    tokens,
    scales,
    motion,
    holder,
    token: {
      cx: Motion.mix({ t: returning, from: holder.x, to: 480 }),
      cy: Motion.mix({ t: returning, from: holder.y, to: 430 }),
      r: 12,
      fill: accent,
      opacity: motion.reveal(frame, 18),
    },
    slots: getExpiringLeaseTextSlots({
      input,
      theme,
      canvas: { width: 960, height: 600 },
    }),
  };
}
