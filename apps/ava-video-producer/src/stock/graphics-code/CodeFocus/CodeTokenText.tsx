import {
  getTextPresentationFromRun,
  type TextPresentation,
} from "../../../textMetrics/theme/getTextPresentationFromRun";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { LEGACY_ACCENT_HEX } from "../../presets/legacy/legacyAccentHex";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getCodeFocusLineLayout } from "../../presets/CodeFocus/getCodeFocusTextSlots";
import type { ReactNode } from "react";

type Props = Readonly<{
  line: ReturnType<typeof getCodeFocusLineLayout>;
  accent: string;
}>;
/** Paints colored tokens from one run, retaining authored source ids. */
export function CodeTokenText({ line, accent }: Props): ReactNode {
  const filter = GraphicThemeHooks.useGraphicFilter("text.graphic.code");
  const presentation = _getPresentation(line);
  const role = line.slot.role;
  return (
    <text
      style={presentation.attributes}
      aria-label={line.slot.text}
      data-text-slot={line.slot.slotId}
      textAnchor="start"
      filter={filter}
      fillOpacity={role.alpha < 1 ? role.alpha : undefined}
      strokeWidth={role.strokeWidth}
      paintOrder={role.strokeWidth ? "stroke" : undefined}
      xmlSpace="preserve"
    >
      <CodeSpans line={line} accent={accent} presentation={presentation} />
    </text>
  );
}

function _getPresentation(line: Props["line"]): TextPresentation {
  const measured = getStockTextLayoutFromSlot(line.slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  if (measured.value.profile !== "generic") {
    throw new Error("CodeTokenText requires a generic measured line");
  }
  return getTextPresentationFromRun({
    style: measured.value.style,
    run: measured.value.layout.lines[0]?.run,
  });
}

function CodeSpans({
  line,
  accent,
  presentation,
}: Props & Readonly<{ presentation: TextPresentation }>): ReactNode {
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
            const fill = getContentColorFromValue({
              value:
                token?.color === LEGACY_ACCENT_HEX
                  ? "accent"
                  : (token?.color ?? "$color.text"),
              options: { tokens, accent },
            });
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
