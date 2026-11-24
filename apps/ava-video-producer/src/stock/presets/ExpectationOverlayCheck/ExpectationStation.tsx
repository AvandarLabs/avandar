import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ComparisonVerdict } from "./ComparisonVerdict/ComparisonVerdict";
import {
  ExpectationGeometry,
  getExpectationState,
} from "./ExpectationGeometry";
import { StationSheets } from "./StationSheets";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  index: number;
  frame: number;
  input: Input;
  accent: string;
};
/** Frames between neighbouring stations appearing. */
const STATION_STAGGER_FRAMES = 8;
/** Frames a station takes to fade in. */
const STATION_FRAMES = 14;
/**
 * One station retains both values, with explicit mismatch or missing evidence.
 */
export function ExpectationStation({
  item,
  index,
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state = getExpectationState(item);
  const judged = frame >= ExpectationGeometry.judgmentCue;
  const y = ExpectationGeometry.stationY(index);
  const comparison = { item, y, frame, input, state, accent, index };
  const label = useStockWrappedTextSlot(`tests.${index}.label`);
  const expected = useStockWrappedTextSlot(`tests.${index}.labels.expected`);
  const observed = useStockWrappedTextSlot(`tests.${index}.labels.observed`);
  return (
    <g
      data-case={item.id}
      data-state={state}
      opacity={Motion.ramp({
        frame,
        at: 12 + index * motion.scaleStagger(STATION_STAGGER_FRAMES),
        dur: motion.scale(STATION_FRAMES),
        easing: motion.reveal.easing,
      })}
    >
      <LabelSlots
        slotContexts={[label, expected, observed]}
        labels={[label, expected, observed].map((slot) => {
          return [slot.text, slot.x, slot.y, slot.width, 12, slot.maxLines];
        })}
      />
      {input.showInputs ? (
        <g data-input={item.id}>
          <StationInputLabel index={index} />
        </g>
      ) : undefined}
      <StationSheets {...comparison} />
      {judged ? <ComparisonVerdict {...comparison} /> : undefined}
    </g>
  );
}

function StationInputLabel({ index }: Readonly<{ index: number }>): ReactNode {
  const slot = useStockWrappedTextSlot(`tests.${index}.inputLabel`);
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[slot.text, slot.x, slot.y, slot.width, 12, slot.maxLines]]}
    />
  );
}
