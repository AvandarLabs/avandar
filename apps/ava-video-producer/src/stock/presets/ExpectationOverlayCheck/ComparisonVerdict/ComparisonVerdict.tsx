import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { StateGlyph } from "./StateGlyph";
import type { Input } from "../ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  index: number;
  state: string;
  y: number;
  input: Input;
  accent: string;
};
/** Registered equality is judged while missing observations stay unobserved. */
export function ComparisonVerdict({
  item,
  index,
  state,
  y,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`tests.${index}.verdict`);
  return (
    <g data-verdict={item.observed === null ? undefined : item.id}>
      <LabelSlots
        slotContexts={[slot]}
        labels={[[slot.text, slot.x, slot.y, slot.width, 12, slot.maxLines]]}
      />
      {input.showStateGlyphs ? (
        <StateGlyph state={state} y={y} accent={accent} />
      ) : undefined}
    </g>
  );
}
