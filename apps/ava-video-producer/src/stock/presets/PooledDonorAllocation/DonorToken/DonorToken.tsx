import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { DonorRequestOrdinal } from "./DonorRequestOrdinal";
import { DonorTokenOutline } from "./DonorTokenOutline";
import { useDonorTokenPresentation } from "./useDonorTokenPresentation";
import type { getAllocationTokensFromInputAndFrame } from "../getAllocationTokensFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  token: ReturnType<typeof getAllocationTokensFromInputAndFrame>[number];
  requestOrdinal: number;
  accent: string;
};
/** Donor identity and earmark ribbon remain on the same single-credit token. */
export function DonorToken(props: Readonly<Props>): ReactNode {
  const { token } = props;
  const presentation = useDonorTokenPresentation(props);
  const prefix = `tokens.${token.donorIndex}.${token.unitIndex}`;
  const markSlot = useStockRawTextSlot(`${prefix}.mark`);
  const isFlexible = token.donor.earmarkedRequestId === null;
  const color = presentation.tokens.color;
  return (
    <g
      data-token={`${token.donorIndex}:${token.unitIndex}`}
      data-donor={token.donor.id}
      data-owner={token.owner}
      data-request={token.arrived ? (token.requestId ?? undefined) : undefined}
      data-earmark={token.donor.earmarkedRequestId ?? undefined}
      data-flexible={isFlexible}
      data-x={token.x}
      data-y={token.y}
      transform={`translate(${token.x} ${token.y})`}
    >
      <DonorTokenOutline {...presentation} />
      <LiteralDataText
        slotContext={markSlot}
        value={token.donor.mark}
        x={-12}
        y={3}
        color={color.text}
      />
      {isFlexible ? (
        <path d="M0 9 L4 13 L0 17 L-4 13 Z" fill={color.accentAlt} />
      ) : (
        <>
          <path d="M-7 8 H7 V20 L0 17 L-7 20 Z" fill={color.highlight} />
          <DonorRequestOrdinal
            slotId={`${prefix}.ordinal`}
            fill={color.ground}
          />
        </>
      )}
    </g>
  );
}
