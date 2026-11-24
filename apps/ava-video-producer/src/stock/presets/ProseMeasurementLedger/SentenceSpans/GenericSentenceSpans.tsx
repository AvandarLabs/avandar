import { getTextPresentationFromRun } from "../../../../textMetrics/theme/getTextPresentationFromRun";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getSanitizedSentenceFromInput,
  getSentenceGlyphsFromMeasuredLayout,
} from "../getSentenceGlyphsFromInput";
import { GenericSentenceTextLines } from "./GenericSentenceTextLines";
import { GenericSentenceUnderlines } from "./GenericSentenceUnderlines";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ProseFragmentSpan } from "../ProseLedgerTextGeometry";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  spans: readonly ProseFragmentSpan[];
  measured: StockTextLayout & { profile: "generic" };
};

/**
 * Paints the checked generic source sentence as one measured `<text>` element
 * with positioned `<tspan>` glyphs and optional span-aligned guide underlines.
 */
export function GenericSentenceSpans({
  input,
  frame,
  accent,
  spans,
  measured,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const sanitized = getSanitizedSentenceFromInput(input);
  const { slot, layout, style } = measured;
  const attributes = getTextPresentationFromRun({ style });
  const glyphs = getSentenceGlyphsFromMeasuredLayout({ layout, sanitized });
  const role = slot.role;
  return (
    <g aria-label={sanitized.originalText} data-source-glyph-run>
      <text
        data-text-slot={slot.slotId}
        style={attributes.attributes}
        aria-label={sanitized.originalText}
        fill={tokens.color.text}
        fillOpacity={role.alpha < 1 ? role.alpha : undefined}
        stroke={role.strokeWidth ? tokens.color.text : undefined}
        strokeWidth={role.strokeWidth}
        paintOrder={role.strokeWidth ? "stroke" : undefined}
        textAnchor="start"
      >
        <GenericSentenceTextLines
          lines={layout.lines}
          style={style}
          x={slot.x}
          y={slot.y}
        />
      </text>
      {input.showSourceSpans ? (
        <GenericSentenceUnderlines
          frame={frame}
          accent={accent}
          spans={spans}
          glyphs={glyphs}
        />
      ) : null}
    </g>
  );
}
