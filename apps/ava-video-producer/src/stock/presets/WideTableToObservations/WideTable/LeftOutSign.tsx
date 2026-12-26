import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  BOX_PAD,
  getSignMetrics,
} from "../observationLayout/observationLayout.constants";
import { getWideRooms, getWordsRoom } from "../wideRoomHelpers";
import type { MeasuredCell } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  cell: MeasuredCell;
  layout: ObservationLayout;
  accent: string;
};

/** The heaviest its lines may be, as a part of half its width. */
const MOST_STROKE = 0.35;

/** The crossed out circle beside a missing cell that gets no row. */
export function LeftOutSign({
  frame,
  cell,
  layout,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const { radius, gap } = getSignMetrics(layout.type.data);
  const strokeWidth = Math.min(
    useCappedStroke("default"),
    MOST_STROKE * radius,
  );
  const room = getWordsRoom({
    room: getWideRooms({ layout, cell }).cell,
    layout,
  });
  const cx = room.x + layout.missingWidth + 2 * BOX_PAD + gap + radius;
  const cy = (room.top + room.bottom) / 2;
  const reach = radius * Math.SQRT1_2;
  return (
    <CueFadeIn
      data-left-out={cell.key}
      frame={frame}
      cue={cell.turn.from}
      last={cell.turn.last}
      step="entrance"
    >
      <SteadyShape
        shape={{ kind: "circle", cx, cy, r: radius }}
        profile={sketch.shape}
        {...{ stroke, strokeWidth }}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${cx - reach} ${cy - reach} L${cx + reach} ${cy + reach}`,
        }}
        profile={sketch.shape}
        {...{ stroke, strokeWidth }}
      />
    </CueFadeIn>
  );
}
