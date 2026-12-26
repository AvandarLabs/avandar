import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  remaining: number;
  total: number;
  accent: string;
  graphicTokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Counts the credits in the pool at the current frame. */
export function PoolBalance({
  remaining,
  total,
  accent,
  graphicTokens,
}: Readonly<Props>): ReactNode {
  return (
    <MeasuredSvgText
      role="secondary"
      fit={{
        slotId: "pool.remaining",
        fieldPath: ["contributions"],
        envelopeTexts: Array.from({ length: total + 1 }, (_, count) => {
          return String(count);
        }),
      }}
    >
      <text
        data-pool-balance={remaining}
        x={220}
        y={277}
        fill={accent}
        fontSize={graphicTokens.text.graphic.secondary.fontSize}
        fontFamily={graphicTokens.text.graphic.secondary.fontFamily}
        fontWeight={graphicTokens.text.graphic.secondary.fontWeight}
      >
        {remaining}
      </text>
    </MeasuredSvgText>
  );
}
