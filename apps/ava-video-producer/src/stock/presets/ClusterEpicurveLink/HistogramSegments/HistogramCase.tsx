import { CaseNumber } from "../CaseNumber";
import { useCaseColors } from "../useCaseColors";
import type { CaseUnit } from "../clusterScene/getChartFromInput";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** The place of the case in the list. */
  index: number;
  onsetBinId: string | null;
  unit: CaseUnit;
  /** How far the case was found. */
  light: number;
  accent: string;
};

/** The block of one case, with its number. */
export function HistogramCase({
  id,
  index,
  onsetBinId,
  unit,
  light,
  accent,
}: Readonly<Props>): ReactNode {
  const { fill, ink } = useCaseColors({ accent, on: "ground" })(light);
  return (
    <g
      data-histogram-case={id}
      data-onset-bin={onsetBinId ?? undefined}
      data-unknown-onset={onsetBinId === null}
    >
      <rect {...unit} fill={fill} />
      <CaseNumber mark="unit" color={ink} {...{ index }} bounds={unit} />
    </g>
  );
}
