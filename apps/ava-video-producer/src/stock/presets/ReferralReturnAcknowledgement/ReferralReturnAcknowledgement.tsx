import { prop } from "@avandar/utils";
import { FitText } from "../../primitives/FitText/FitText";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReferralLaneStateFromFrame } from "./getReferralLaneStateFromFrame";
import { getReferralRows } from "./getReferralRows";
import { getReferralTimeline } from "./getReferralTimeline";
import { ReferralLanes } from "./ReferralLane/ReferralLanes";
import { ReferralLedger } from "./ReferralLedger/ReferralLedger";
import { ReferralServices } from "./ReferralServices";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

/** Explicit referral facts and local frame. */
export type Props = GraphicProps & { input: Input };

const OPENING = { start: 12, end: 39, latestStart: 22 };
const CAPTION = {
  fit: { slotId: "sceneLabel", fieldPath: ["sceneLabel"] },
  x: 50,
  y: 38,
  width: 850,
  fontSize: 14,
  maxLines: 2,
} as const;
/** From the last return track to the end of the service areas. */
const AREA_MARGINS = { withLedger: 10, withCaptions: 45 };

/** How far each part has appeared, by its place in the opening. */
function _getOpeningOpacity({
  frame,
  motion,
  index,
}: Readonly<{ frame: number; motion: VideoMotion; index: number }>): number {
  // A theme with neither tempo nor stagger gives no number at all here.
  const stagger = index * motion.stagger.list || 0;
  const from = Math.min(OPENING.start + stagger, OPENING.latestStart) - 1;
  return getSteadyProgress({
    frame,
    from,
    to: Math.min(from + motion.hero, OPENING.end),
    easing: motion.reveal.easing,
  });
}

/**
 * People go to the service they were referred to and stay there. Only a
 * message comes back, on a track of its own, to close their referral.
 */
export function ReferralReturnAcknowledgement({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { referrals, showLedger } = input;
  const rows = getReferralRows(input);
  const lanes = getReferralTimeline({ referrals, motion }).map((timeline) => {
    return getReferralLaneStateFromFrame({ timeline, frame, motion });
  });
  const getOpacity = (index: number) => {
    return _getOpeningOpacity({ frame, motion, index });
  };
  const margin = showLedger
    ? AREA_MARGINS.withLedger
    : AREA_MARGINS.withCaptions;
  return (
    <g>
      <g data-opening="setting" opacity={getOpacity(0)}>
        <FitText
          {...CAPTION}
          text={input.sceneLabel}
          breakLongWords
          normalizeWhitespace
        />
        <ReferralServices
          services={input.services}
          bottom={rows[rows.length - 1].trackY + margin}
        />
      </g>
      <ReferralLanes {...{ input, accent, rows, lanes, getOpacity }} />
      {showLedger ? (
        <g data-opening="ledger" opacity={getOpacity(referrals.length)}>
          <ReferralLedger
            copy={input.copy}
            states={lanes.map(prop("state"))}
            accent={accent}
          />
        </g>
      ) : undefined}
    </g>
  );
}
