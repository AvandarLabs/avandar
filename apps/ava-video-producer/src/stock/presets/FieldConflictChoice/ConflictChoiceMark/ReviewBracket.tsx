import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAX_MARK_STROKE } from "./ConflictChoiceMark.constants";
import type { ReactNode } from "react";

type Props = { fieldId: string; y: number; opacity: number };

/** A neutral brace in the gutter of a row that no source has settled. */
export function ReviewBracket({
  fieldId,
  y,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-review-field={fieldId}>
      <SteadyShape
        shape={{ kind: "path", d: `M468 ${y + 34}h12v58h12` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.textMuted}
        strokeWidth={Math.min(
          scales.stroke(tokens.stroke.hairline),
          MAX_MARK_STROKE,
        )}
        opacity={opacity}
      />
    </g>
  );
}
