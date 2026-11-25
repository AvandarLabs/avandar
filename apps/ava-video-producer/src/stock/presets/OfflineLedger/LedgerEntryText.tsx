import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LedgerCheckedLabel } from "./LedgerCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  entryIndex: number;
  y: number;
  showLabels: boolean;
};
/** Complete entry text occupies fixed two-line label and value slots. */
export function LedgerEntryText({
  entryIndex,
  y,
  showLabels,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return showLabels ? (
    <g>
      <LedgerCheckedLabel slotId={`entries.${entryIndex}.label`} />
      <LedgerCheckedLabel slotId={`entries.${entryIndex}.value`} />
    </g>
  ) : (
    <SketchedShape
      shape={{ kind: "path", d: `M232 ${y - 7} H420 M472 ${y - 7} H718` }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={scales.stroke(tokens.stroke.emphasis)}
    />
  );
}
