import { FitText } from "../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CapabilityGlyph } from "./CapabilityGlyph";
import { KEY_CUE, SETUP_END } from "./capabilitySchedule";
import { useCapabilityFade } from "./useCapabilityFade";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
/** Baseline of the labels. */
const LABEL_Y = 548;
/** Middle of the marks, level with the letters beside them. */
const GLYPH_Y = 544;
/**
 * The key to all four states, settled before the first row appears. It is the
 * same with notes on or off, so a dash is always named.
 */
export function CapabilityLegend({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const opacity = useCapabilityFade({
    frame,
    cue: KEY_CUE,
    end: SETUP_END,
    length: "hero",
  });
  const states = ["included", "absent", "conditional", "unknown"] as const;
  return (
    <g opacity={opacity} data-capability-key="true">
      {states.map((state, index) => {
        const label = {
          text: input.stateLabels[state],
          x: 94 + index * 218,
          y: LABEL_Y,
          width: 180,
          fontSize: 14 as const,
          maxLines: 2,
        };
        return (
          <g key={state} aria-label={label.text}>
            <CapabilityGlyph state={state} x={76 + index * 218} y={GLYPH_Y} />
            <FitText
              {...label}
              fit={{
                slotId: `stateLabels.${state}`,
                fieldPath: ["stateLabels", state],
                bounds: STOCK_TEXT_CANVAS,
              }}
              breakLongWords
              normalizeWhitespace
              color={tokens.color.textMuted}
            />
          </g>
        );
      })}
    </g>
  );
}
