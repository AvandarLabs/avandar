import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HandoverCheckedLabel } from "../HandoverCheckedLabel";
import { HandoverUnit } from "../HandoverUnit/HandoverUnit";
import { QuantityLine } from "./QuantityLine";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number; accent: string };
/** One offered-good row preserves its full units and optional quantity list. */
export function HandoverGoodsRow({
  input,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const content = input.contents[index];
  return (
    <g>
      <HandoverCheckedLabel slotId={`contents.${index}.label`} />
      <SketchedShape
        shape={{ kind: "path", d: `M190 ${210 + index * 80} H335` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
      {input.showQuantityList ? (
        <QuantityLine content={content} index={index} />
      ) : undefined}
      {Array.from({ length: content.offeredUnits }, (_, unitIndex) => {
        return (
          <HandoverUnit
            key={unitIndex}
            input={input}
            frame={frame}
            contentIndex={index}
            unitIndex={unitIndex}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
