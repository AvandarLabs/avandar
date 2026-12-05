import { LEGACY_ACCENT_HEX } from "../../presets/legacy/legacyAccentHex";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextPresentation } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { CodeFocusInput } from "../../presets/CodeFocus/CodeFocus.schema";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  codeTokens: CodeFocusInput["lines"][number];
  index: number;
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

function _getTokenRanges(codeTokens: Props["codeTokens"], index: number) {
  let end = 0;
  return codeTokens.map(({ text, color }, tokenIndex) => {
    const start = end;
    end += text.length;
    return {
      start,
      end,
      color,
      tokenId: `lines.${index}.tokens.${tokenIndex}`,
    };
  });
}

/** Paints styled token tspans from a measured run for CodeTokenText. */
export function CodeSpans({
  slot,
  codeTokens,
  index,
  accent,
  presentation,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = slot.role;
  const ranges = _getTokenRanges(codeTokens, index);
  return (
    <>
      {presentation.profile === "generic"
        ? presentation.spans.map((span, spanIndex) => {
            const token = ranges.find((candidate) => {
              return (
                candidate.start <= span.start && candidate.end > span.start
              );
            });
            const fill = _getSpanFill({ color: token?.color, tokens, accent });
            return (
              <tspan
                key={`${span.start}:${spanIndex}`}
                data-code-token={token?.tokenId}
                data-source-start={span.start}
                data-source-end={span.end}
                x={slot.x + span.x}
                y={slot.y + span.y}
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
