import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPreviewDisplayFromValue } from "./getPreviewDisplayFromValue";
import {
  PREVIEW_VALUE_X,
  ROOMY_PREVIEW_VALUE_SIZE,
} from "./SplicePreview/SplicePreview.constants";
import type { ReactNode } from "react";

type Props = { value: string; y: number; color: string };

/** The value in a font whose glyph places are not measured. */
export function ClassicPreviewValue({
  value,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const { text: textTokens, color: colors } =
    GraphicThemeHooks.useGraphicTokens();
  const { fontFamily, fontWeight, fontSize } = textTokens.graphic.value;
  return (
    <text
      aria-label={value}
      x={PREVIEW_VALUE_X}
      y={y}
      fontFamily={fontFamily}
      fontWeight={fontWeight}
      fontSize={Math.min(fontSize, ROOMY_PREVIEW_VALUE_SIZE)}
      xmlSpace="preserve"
      fill={color}
    >
      {getPreviewDisplayFromValue(value).map(({ text, isMark }, index) => {
        return isMark ? (
          // The stretches of one value never change their order.
          // react-doctor-disable-next-line no-array-index-as-key
          <tspan key={index} fill={colors.textMuted}>
            {text}
          </tspan>
        ) : (
          text
        );
      })}
    </text>
  );
}
