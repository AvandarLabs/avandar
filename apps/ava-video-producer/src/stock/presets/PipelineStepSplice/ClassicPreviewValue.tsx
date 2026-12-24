import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPreviewDisplayFromValue } from "./getPreviewDisplayFromValue";
import {
  LARGEST_PREVIEW_VALUE,
  PREVIEW_VALUE_X,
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
      fontSize={Math.min(fontSize, LARGEST_PREVIEW_VALUE.estimated)}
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
