import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getNumberLevels } from "../getNumberLevels";
import { BAR, SCALE } from "../revenueLayout.constants";
import { RevenueNumber } from "../RevenueNumber";
import type { PeriodPlace } from "../revenueLayout.constants";
import type { Input } from "../TermLimitedRevenueShare.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  place: PeriodPlace;
  accent: string;
  fontSize: number;
};

/** What names both numbers of a scale in a message about them. */
function _getFits(index: number) {
  const prefix = index === 0 ? "" : `periods.${index}.`;
  return {
    start: { slotId: `${prefix}ruler.start`, fieldPath: [] },
    end: {
      slotId: `${prefix}ruler.end`,
      fieldPath: ["periods", index, "receiptsMinor"],
    },
  };
}

/** The scale of a bar, from its own zero to all receipts. */
export function PeriodScale({
  input,
  index,
  place,
  accent,
  fontSize,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const { x, y } = place.bar;
  const [line, tick] = [SCALE.line, SCALE.tick].map((below) => {
    return y + BAR.height + below;
  });
  const [middle, end] = [x + BAR.width / 2, x + BAR.width];
  const number = { y: getNumberLevels({ place, fontSize }).scale, fontSize };
  const fits = _getFits(index);
  const { id, receiptsMinor } = input.periods[index];
  return (
    <g data-period-scale={id}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x} ${tick} V${line} H${end} V${tick} M${middle} ${line} V${tick}`,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      <RevenueNumber {...number} x={x} fit={fits.start}>
        0
      </RevenueNumber>
      <RevenueNumber {...number} x={end} anchor="end" fit={fits.end}>
        {receiptsMinor / input.money.minorUnitsPerUnit}
      </RevenueNumber>
    </g>
  );
}
