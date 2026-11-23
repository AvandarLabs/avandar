import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { Text } from "../../graphics-common/Text";
import { getCodeFocusLineLayout } from "../../presets/CodeFocus/getCodeFocusTextSlots";
import { LEGACY_ACCENT_HEX } from "../../presets/legacy/legacyAccentHex";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CodeTokenText } from "./CodeTokenText";
import type { CodeFocusInput } from "../../presets/CodeFocus/CodeFocus.schema";
import type { ReactNode } from "react";

type CodeLine = CodeFocusInput["lines"][number];
type Props = Readonly<{
  codeTokens: CodeLine;
  index: number;
  accent: string;
}>;
/**
 * One numbered code line. A token in the legacy accent hex keeps meaning the
 * graphic's accent.
 */
export function CodeLineRow({ codeTokens, index, accent }: Props): ReactNode {
  const line = getCodeFocusLineLayout({
    codeTokens,
    index,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  const y = line.slot.y;
  const style = getTextStyleFromTypeStyle({
    role: line.slot.role,
    sizePx: line.slot.fontSize,
    defaultLineHeight: 1.3,
  });
  const isGeneric = style.ok && style.value.profile === "generic";
  return (
    <g>
      <Text
        slotContext={line.gutter}
        role="lineNumber"
        x={line.gutter.x}
        y={y}
        anchor="end"
      >
        {index + 1}
      </Text>
      {isGeneric ? (
        <CodeTokenText line={line} accent={accent} />
      ) : (
        <ClassicCodeLine codeTokens={codeTokens} y={y} accent={accent} />
      )}
    </g>
  );
}

function ClassicCodeLine({
  codeTokens,
  y,
  accent,
}: Readonly<{ codeTokens: CodeLine; y: number; accent: string }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const code = tokens.text.graphic.code;
  return (
    <text
      x={144}
      y={y}
      fontSize={code.fontSize}
      fontFamily={code.fontFamily}
      fontWeight={code.fontWeight}
      xmlSpace="preserve"
    >
      {codeTokens.map((token, j) => {
        return (
          <tspan
            key={j}
            fill={getContentColorFromValue({
              value: token.color === LEGACY_ACCENT_HEX ? "accent" : token.color,
              options: { tokens, accent },
            })}
          >
            {token.text}
          </tspan>
        );
      })}
    </text>
  );
}
