import { Motion } from "../../../../motion";
import { Text } from "../../../graphics-common/Text";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../../geospatial/GeospatialLabels";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { DetailEventLedger } from "../DetailEventLedger";
import { useDetailTextSlots } from "../DetailTextSlotsContext";
import { makeDetailSimplificationFromInput } from "../makeDetailSimplificationFromInput";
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
  const slots = useDetailTextSlots();
  const tolerance = getGeospatialRawTextSlot(slots, "tolerance");
  const motion = GraphicThemeHooks.useGraphicMotion();
  const counted = motion.ramp(frame, COUNT_AT, motion.scale(COUNT_FRAMES));
  const { keptCount, removedCount } = _getCounts(input, counted);
  return (
    <g>
      <GeospatialLabels
        slots={slots}
        ids={["labels.kept", "labels.removed", "labels.unit"]}
      />
      <LedgerCount
        slotId="vertices.kept"
        data-kept-count={keptCount}
        y={210}
        count={keptCount}
      />
      <LedgerCount
        slotId="vertices.removed"
        data-removed-count={removedCount}
        y={274}
        count={removedCount}
      />
      <Text
        x={tolerance.x}
        y={tolerance.y}
        size={TOLERANCE_SIZE}
        slotContext={tolerance}
      >
        ≤ {input.tolerance}
      </Text>
      <DetailEventLedger input={input} />
    </g>
  );
}

function _getCounts(input: Input, counted: number) {
  const { keptIndices, removed } = makeDetailSimplificationFromInput(input);
  const keptCount = Math.round(
    Motion.mix({
      t: counted,
      from: 0,
      to: keptIndices.length,
    }),
  );
  const removedCount = Math.round(
    Motion.mix({
      t: counted,
      from: 0,
      to: removed.length,
    }),
  );
  return { keptCount, removedCount };
}
