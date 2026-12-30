import { propEq } from "@avandar/utils";
import { cacheByOwnerAndContent } from "../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AllocationCoordinator } from "./AllocationCoordinator/AllocationCoordinator";
import { DonorTokens } from "./DonorToken/DonorTokens";
import { DonorTrays } from "./DonorTray/DonorTrays";
import { FundingRequests } from "./FundingEnvelope/FundingRequests";
import { FundingLabels } from "./FundingLabels";
import { FundingLegend } from "./FundingLegend/FundingLegend";
import { useFundingLook } from "./fundingLook/useFundingLook";
import { getFundingPlan } from "./fundingPlan/getFundingPlan";
import { FundingPool } from "./FundingPool/FundingPool";
import { getFundingSceneFromPlan } from "./fundingScene/getFundingSceneFromPlan";
import { CREDIT } from "./fundingStage.constants";
import { useRequestTag } from "./RequestTag/useRequestTag";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PooledDonorAllocation.schema";
import type { ReactNode } from "react";

/** Complete authored funding input and shared frame controls. */
export type Props = GraphicProps & { input: Input };

type PlanInput = Omit<Parameters<typeof getFundingPlan>[0], "motion">;

/** Keeping the credits apart takes a search, so a clip is planned once. */
const getPlan = cacheByOwnerAndContent(
  (motion: VideoMotion, input: PlanInput) => {
    return getFundingPlan({ ...input, motion });
  },
);

/**
 * Donors tip their credits into a shared pool. A coordinator then takes the
 * credits of each request from there to its envelope, one batch at a time.
 * Every credit keeps the mark of its donor and what it is earmarked for.
 */
export function PooledDonorAllocation({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const look = useFundingLook(accent);
  const { depth: tagged } = useRequestTag();
  const plain = CREDIT.radius + look.lines.credit / 2;
  const plan = getPlan(motion, { input, depths: { tagged, plain } });
  const scene = getFundingSceneFromPlan({ plan, frame, motion });
  const { credits, tip, coordinator } = scene;
  return (
    <g>
      <FundingLabels input={input} columns={plan.columns} />
      <FundingLegend labels={input.labels} look={look} />
      <FundingPool
        labels={input.labels}
        numRemaining={credits.filter(propEq("owner", "pool")).length}
        numCredits={credits.length}
        hasTotals={input.showAllocationTotals}
        look={look}
      />
      <FundingRequests
        input={input}
        envelopes={plan.envelopes}
        scene={scene}
        look={look}
      />
      <DonorTrays
        contributions={input.contributions}
        columns={plan.columns}
        tip={tip}
        look={look}
      />
      <AllocationCoordinator pose={coordinator} look={look} />
      <DonorTokens requests={input.requests} credits={credits} look={look} />
    </g>
  );
}
