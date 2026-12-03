import { LEGACY_ACCENT_HEX } from "../../presets/legacy/legacyAccentHex";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextPresentation } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type { getCodeFocusLineLayout } from "../../presets/CodeFocus/getCodeFocusTextSlots";
import type { ReactNode } from "react";

type Props = {
  line: ReturnType<typeof getCodeFocusLineLayout>;
  accent: string;
  presentation: TextPresentation;
};

function _getSpanFill(
  options: Readonly<{
    color: string | undefined;
    tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
    accent: string;
  }>,
): string {
  const { color, tokens, accent } = options;
  return getContentColorFromValue({
    value: color === LEGACY_ACCENT_HEX ? "accent" : (color ?? "$color.text"),
    options: { tokens, accent },
  });
}

/** Paints styled token tspans from a measured run for CodeTokenText. */
export function CodeSpans({
  line,
  accent,
  presentation,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = line.slot.role;
  return (
    <>
      {presentation.profile === "generic"
        ? presentation.spans.map((span, index) => {
            const token = line.tokens.find((candidate) => {
              return (
                candidate.start <= span.start && candidate.end > span.start
              );
            });
            const fill = _getSpanFill({ color: token?.color, tokens, accent });
            return (
              <tspan
                key={`${span.start}:${index}`}
                data-code-token={token?.tokenId}
                data-source-start={span.start}
                data-source-end={span.end}
                x={line.slot.x + span.x}
                y={line.slot.y + span.y}
                fontFamily={span.fontFamily}
                fontWeight={span.fontWeight}
                letterSpacing={span.letterSpacing}
                fill={fill}
                stroke={role.strokeWidth ? fill : undefined}
              >
                {span.text}
              </tspan>
            );
          })
        : null}
    </>
  );
}
