import { prop } from "@avandar/utils";
import { getPourPlan, type PourFlight } from "../creditPour/getPourPlan";
import {
  getFundingScheduleFromMotion,
  type FundingSchedule,
  type ScheduleMotion,
} from "../getFundingScheduleFromMotion";
import { getBatchRoutes, type BatchRoute } from "./getBatchRoutes";
import {
  getCreditSeatsFromInput,
  type CreditSeat,
} from "./getCreditSeatsFromInput";
import {
  getDonorColumnsFromInput,
  type DonorColumn,
} from "./getDonorColumnsFromInput";
import {
  getEnvelopesFromInput,
  type EnvelopePlace,
} from "./getEnvelopesFromInput";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { CreditDepths } from "../creditPour/getPourRouteFromSeat";
import type { Input } from "../PooledDonorAllocation.schema";

/** The theme's timing and curves that the clip is made from. */
export type FundingMotion = ScheduleMotion &
  Pick<VideoMotion, "travel" | "entrance">;

/** Every place and time of a clip that does not depend on the frame. */
export type FundingPlan = {
  columns: DonorColumn[];
  envelopes: EnvelopePlace[];
  seats: CreditSeat[];
  /** One for each seat. */
  flights: PourFlight[];
  /** One for each request that credits go to, in their order. */
  batches: BatchRoute[];
  schedule: FundingSchedule;
};

/** Plans a whole clip once, for `getFundingSceneFromPlan` on each frame. */
export function getFundingPlan({
  input,
  motion,
  depths,
}: Readonly<{
  input: Input;
  motion: FundingMotion;
  depths: CreditDepths;
}>): FundingPlan {
  const columns = getDonorColumnsFromInput(input);
  const seats = getCreditSeatsFromInput(input);
  const requestIds = input.requests.map(prop("id")).filter((id) => {
    return seats.some(({ identity }) => {
      return identity.requestId === id;
    });
  });
  const schedule = getFundingScheduleFromMotion({
    motion,
    numBatches: requestIds.length,
  });
  const { lag } = schedule.pour;
  const { easing } = motion.travel;
  return {
    columns,
    envelopes: getEnvelopesFromInput(input),
    seats,
    flights: getPourPlan({ seats, columns, depths, lag, easing }),
    batches: getBatchRoutes({ seats, requestIds }),
    schedule,
  };
}
