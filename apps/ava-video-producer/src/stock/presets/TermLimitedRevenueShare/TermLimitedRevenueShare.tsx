import { RevenuePeriod } from "./RevenuePeriod/RevenuePeriod";
import { RevenueWords } from "./RevenueWords";
import { TermSign } from "./TermSign/TermSign";
import { useRevenueType } from "./useRevenueType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

/** Frame-driven independent cash-flow comparison. */
export type Props = GraphicProps & { input: Input };

/** Closes one temporary outlet without changing receipts or operating flow. */
export function TermLimitedRevenueShare({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const type = useRevenueType(input);
  return (
    <g>
      <RevenueWords input={input} accent={accent} type={type} />
      {input.periods.map(({ id }, index) => {
        return (
          <RevenuePeriod key={id} {...{ frame, input, index, accent, type }} />
        );
      })}
      <TermSign frame={frame} input={input} />
    </g>
  );
}
