import { DonorTray } from "./DonorTray";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { DonorColumn } from "../fundingPlan/getDonorColumnsFromInput";
import type { Input } from "../PooledDonorAllocation.schema";
import type { ReactNode } from "react";

type Props = {
  contributions: Input["contributions"];
  columns: readonly DonorColumn[];
  /** From level at 0 to tipped at 1. All donors pour together. */
  tip: number;
  look: FundingLook;
};

/** Every donor with a tray, side by side over the pool. */
export function DonorTrays({
  contributions,
  columns,
  tip,
  look,
}: Readonly<Props>): ReactNode {
  return contributions.map(({ id }, index) => {
    return (
      <DonorTray
        key={id}
        column={columns[index]}
        donorIndex={index}
        tip={tip}
        look={look}
      />
    );
  });
}
