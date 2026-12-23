import { Motion } from "../../../../motion";
import { Text } from "../../../graphics-common/Text";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DetailEventLedger } from "../DetailEventLedger";
import { makeDetailSimplificationFromInput } from "../makeDetailSimplificationFromInput";
import { DetailLedgerLabels } from "./DetailLedgerLabels";
import { LedgerCount } from "./LedgerCount";
import type { Input } from "../GeometryDetailBudget.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
};
const COUNT_AT = 111;
const COUNT_FRAMES = 28;
const TOLERANCE_SIZE = "md";
/** Retained and removed counts accompany their actual algorithm outputs. */
export function DetailLedger({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const counted = motion.ramp(frame, COUNT_AT, motion.scale(COUNT_FRAMES));
  const { keptIndices, removed } = makeDetailSimplificationFromInput(input);
  const countFromTotal = (total: number) => {
    return Math.round(Motion.mix({ t: counted, from: 0, to: total }));
  };
  const keptCount = countFromTotal(keptIndices.length);
  const removedCount = countFromTotal(removed.length);
  return (
    <g>
      <DetailLedgerLabels labels={input.labels} />
      <LedgerCount
        data-kept-count={keptCount}
        kind="kept"
        y={210}
        count={keptCount}
        total={keptIndices.length}
      />
      <LedgerCount
        data-removed-count={removedCount}
        kind="removed"
        y={274}
        count={removedCount}
        total={removed.length}
      />
      <Text
        x={480}
        y={382}
        size={TOLERANCE_SIZE}
        fit={{ slotId: "tolerance", fieldPath: ["tolerance"] }}
      >
        ≤ {input.tolerance}
      </Text>
      <DetailEventLedger input={input} />
    </g>
  );
}
