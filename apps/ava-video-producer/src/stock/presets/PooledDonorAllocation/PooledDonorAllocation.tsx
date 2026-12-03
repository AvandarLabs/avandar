import { propEq } from "@avandar/utils";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AllocationCoordinator } from "./AllocationCoordinator/AllocationCoordinator";
import { DonorToken } from "./DonorToken/DonorToken";
import { DonorTray } from "./DonorTray/DonorTray";
import { FundingLabels } from "./FundingLabels/FundingLabels";
import { FundingPool } from "./FundingPool";
import { FundingRequests } from "./FundingRequests";
import { getAllocationTokensFromInputAndFrame } from "./getAllocationTokensFromInputAndFrame";
import { getPooledDonorAllocationTextSlots } from "./getPooledDonorAllocationTextSlots/getPooledDonorAllocationTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PooledDonorAllocation.schema";
import type { ReactNode } from "react";
/** Complete authored funding input and shared frame controls. */
export type Props = GraphicProps & { input: Input };

function _getRequestOrdinal(
  input: Readonly<Input>,
  earmarkedRequestId: string | null,
): number {
  return earmarkedRequestId === null
    ? 0
    : input.requests.findIndex(propEq("id", earmarkedRequestId)) + 1;
}

/** Attributed credits pool, then move only into their configured requests. */
export function PooledDonorAllocation(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getPooledDonorAllocationTextSlots({ input, theme });
  const tokens = getAllocationTokensFromInputAndFrame({ input, frame, motion });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <FundingLabels input={input} />
        <FundingPool input={input} tokens={tokens} accent={accent} />
        <FundingRequests
          input={input}
          tokens={tokens}
          frame={frame}
          accent={accent}
        />
        {input.contributions.map((donor, donorIndex) => {
          return (
            <DonorTray
              key={donor.id}
              input={input}
              frame={frame}
              donorIndex={donorIndex}
            />
          );
        })}
        <AllocationCoordinator input={input} frame={frame} tokens={tokens} />
        {tokens.map((token) => {
          return (
            <DonorToken
              key={`${token.donorIndex}:${token.unitIndex}`}
              token={token}
              requestOrdinal={_getRequestOrdinal(
                input,
                token.donor.earmarkedRequestId,
              )}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
