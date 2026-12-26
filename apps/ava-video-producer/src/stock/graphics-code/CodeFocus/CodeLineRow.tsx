import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { Text } from "../../graphics-common/Text";
import { LEGACY_ACCENT_HEX } from "../../presets/legacy/legacyAccentHex";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIRST_LINE_Y, LINE_STEP } from "./CodeFocus.constants";
import { CodeTokenText } from "./CodeTokenText";
import { useCodeWindowBodyBounds } from "./useCodeWindowBodyBounds";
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
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const code = tokens.text.graphic.code;
  const bounds = useCodeWindowBodyBounds();
  const isCurated =
    VIDEO_FONT_REGISTRY[tokens.text.graphic.lineNumber.fontId].source ===
    "curated";
  const gutterFit = isCurated
    ? { slotId: `lines.${index}.gutter`, fieldPath: ["lines", index], bounds }
    : undefined;
  const y = FIRST_LINE_Y + index * LINE_STEP;
  return (
    <g>
      <Text role="lineNumber" x={111} y={y} anchor="end" fit={gutterFit}>
        {index + 1}
      </Text>
      <CodeTokenText {...{ codeTokens, index, accent }}>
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
                  value:
                    token.color === LEGACY_ACCENT_HEX ? "accent" : token.color,
                  options: { tokens, accent },
                })}
              >
                {token.text}
              </tspan>
            );
          })}
        </text>
      </CodeTokenText>
    </g>
  );
}
