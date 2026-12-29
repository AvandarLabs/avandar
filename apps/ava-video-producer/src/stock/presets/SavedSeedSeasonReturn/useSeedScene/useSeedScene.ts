import { Motion } from "../../../../motion";
import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import { getSeedLedger } from "../getSeedLedger";
import { getSeedTransfersFromBalances } from "../getSeedTransfersFromBalances";
import { SEED_CUES } from "../seedCues.constants";
import { SEED_PLACES } from "../seedPlaces.constants";
import { getCultivatorPose, getFurrowEnd } from "./cultivatorPoseHelpers";
import { getLidPlace } from "./getLidPlace";
import { getSeedShares } from "./seedShareHelpers";
import type { SeedLedger } from "../getSeedLedger";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { CultivatorPose } from "./cultivatorPoseHelpers";
import type { Point } from "./getCarryPoint";
import type { SeedShare } from "./seedShareHelpers";

/** How far a move has come on this frame, from 0 to 1, in the theme's curve. */
export type GetProgress = (
  span: Readonly<{ from: number; to: number }>,
) => number;

/** Everything that changes from frame to frame. */
export type SeedScene = {
  balances: ReturnType<typeof getSeedBalancesFromInput>;
  ledger: SeedLedger;
  shares: SeedShare[];
  lid: Point;
  pose: CultivatorPose;
  /** The left end of the furrow, from its first frame on. */
  furrowX: number | undefined;
  /** How much of the stubble of the last season is left, from 0 to 1. */
  stubble: number;
};

/** The state of a frame. All of its parts read one list of transfers. */
export function useSeedScene({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): SeedScene {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const getProgress: GetProgress = ({ from, to }) => {
    return getSteadyProgress({ frame, from, to, easing });
  };
  const { scale } = motion;
  const balances = getSeedBalancesFromInput(input);
  const transfers = getSeedTransfersFromBalances(balances);
  const parts = { frame, balances, transfers, getProgress, scale };
  const { storage, discarded, furrow } = SEED_CUES;
  const hasFurrow = balances.sown > 0 && frame >= furrow;
  const { bed } = SEED_PLACES;
  return {
    balances,
    ledger: getSeedLedger(parts),
    shares: getSeedShares(parts),
    lid: getLidPlace(parts),
    pose: getCultivatorPose(parts),
    furrowX: hasFurrow
      ? Motion.mix({
          t: getProgress({ from: furrow, to: getFurrowEnd(scale) }),
          from: bed.end,
          to: bed.x,
        })
      : undefined,
    stubble:
      1 -
      getProgress({
        from: storage,
        to: Math.min(discarded, storage + scale(discarded - storage)),
      }),
  };
}
