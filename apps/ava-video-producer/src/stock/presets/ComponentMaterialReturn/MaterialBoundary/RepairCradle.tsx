import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BENCH } from "../getMaterialBoardFromInput";
import { MaterialRouteMark } from "../MaterialRouteMark";
import { MATERIAL_WORDS } from "../materialWords.constants";
import type { MaterialBoard } from "../getMaterialBoardFromInput";
import type { ReactNode } from "react";

type Props = {
  board: MaterialBoard;
  frame: number;
  /** When the first part for repair is gripped, and when it gets here. */
  cue: number;
  last: number;
  /** Whether it shows the mark of its route, which a name would have. */
  hasMark: boolean;
  stroke: string;
  strokeWidth: number;
};

/** From a resting part to the cup around it. */
const CUP = { side: 5, bottom: 5, lip: 6 };
const FOOT = 13;

/** A stand between the two devices, for parts that are repaired. */
export function RepairCradle({
  board: { floor, middles, part },
  frame,
  cue,
  last,
  hasMark,
  ...line
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { cradle: x } = middles;
  const lane = BENCH.lane + part.height;
  const seat = lane + BENCH.cradleDrop + CUP.bottom;
  const reach = part.width / 2 + CUP.side;
  return (
    <CueFadeIn
      data-repair-cradle="physical"
      frame={frame}
      cue={cue}
      last={last}
      step="reveal"
    >
      <SteadyShape
        {...line}
        profile={sketch.shape}
        fill="none"
        shape={{
          kind: "path",
          d: `M${x - reach} ${lane + CUP.lip}V${seat}H${x + reach}V${lane + CUP.lip}M${x} ${seat}V${floor}M${x - FOOT} ${floor}H${x + FOOT}`,
        }}
      />
      {hasMark ? (
        <MaterialRouteMark
          data-cradle-mark="repair"
          route="repair"
          x={x - FOOT}
          y={floor + MATERIAL_WORDS.mark.drop}
          width={2 * FOOT}
          height={MATERIAL_WORDS.mark.height}
        />
      ) : undefined}
    </CueFadeIn>
  );
}
