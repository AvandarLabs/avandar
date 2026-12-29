import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { getPeriodAmounts } from "../getPeriodAmounts";
import { FILL_CUES } from "../revenueCues.constants";
import { REVENUE_LAYOUTS } from "../revenueLayout.constants";
import { PeriodAmounts } from "./PeriodAmounts";
import { PeriodBar } from "./PeriodBar";
import { PeriodScale } from "./PeriodScale";
import { usePeriodFill } from "./usePeriodFill";
import type { Input } from "../TermLimitedRevenueShare.schema";
import type { RevenueType } from "../useRevenueType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  index: number;
  accent: string;
  type: RevenueType;
};

/** One period on its own: name, bar, scale and the amounts of its parts. */
export function RevenuePeriod({
  frame,
  input,
  index,
  accent,
  type,
}: Readonly<Props>): ReactNode {
  const { reveal, filled } = usePeriodFill({ frame, index });
  const period = input.periods[index];
  const { amounts, ...flows } = getPeriodAmounts({ input, index });
  const place = REVENUE_LAYOUTS[input.arrangementLayout].periods[index];
  const part = { input, index, place, accent, fontSize: type.numbers };
  return (
    <g
      data-period={period.id}
      data-distribution={flows.distribution}
      data-retained={flows.retained}
      data-reveal={reveal}
    >
      <LabelInRoom
        {...place.name}
        text={period.label}
        y={place.name.y + type.words.drop}
        fontSize={type.words.fontSize}
        fit={{
          slotId: `periods.${index}.label`,
          fieldPath: ["periods", index, "label"],
        }}
      />
      <PeriodBar {...{ period, place, accent, amounts, reveal }} />
      <PeriodScale {...part} />
      {input.showAmounts ? (
        <PeriodAmounts
          {...part}
          {...{ frame, amounts }}
          cue={filled}
          last={FILL_CUES[index].read}
        />
      ) : null}
    </g>
  );
}
