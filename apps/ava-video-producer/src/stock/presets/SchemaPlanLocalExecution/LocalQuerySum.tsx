import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { result: number; accent: string; container: TextFitContainer };

/** Fits the local aggregate's native SVG value. */
export function LocalQuerySum({
  result,
  accent,
  container,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <MeasuredSvgText
      role="data"
      fit={{ slotId: "result.value", fieldPath: ["rows"], container }}
      nativePresentation={{ "aria-label": String(result) }}
    >
      <text
        data-local-result={result}
        x={360}
        y={216}
        fill={accent}
        fontFamily={tokens.text.graphic.data.fontFamily}
        fontWeight={tokens.text.graphic.data.fontWeight}
        fontSize={tokens.text.graphic.data.fontSize}
        aria-label={String(result)}
      >
        {String(result)}
      </text>
    </MeasuredSvgText>
  );
}
