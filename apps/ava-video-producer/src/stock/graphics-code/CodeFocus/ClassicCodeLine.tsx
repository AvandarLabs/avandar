import { LEGACY_ACCENT_HEX } from "../../presets/legacy/legacyAccentHex";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { CodeFocusInput } from "../../presets/CodeFocus/CodeFocus.schema";
import type { ReactNode } from "react";

type Props = {
  codeTokens: CodeFocusInput["lines"][number];
  y: number;
  accent: string;
};

/** Paints one code line with classic SVG tspans for CodeLineRow. */
export function ClassicCodeLine({
  codeTokens,
  y,
  accent,
}: Readonly<Props>): ReactNode {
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
      {codeTokens.map((token, tokenIndex) => {
        return (
          <tspan
            key={tokenIndex}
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
