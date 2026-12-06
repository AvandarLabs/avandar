import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import type { useFundingEnvelopePresentation } from "./useFundingEnvelopePresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useFundingEnvelopePresentation>,
  "index" | "x" | "top" | "innerBounds" | "tokens"
>;

/** Paints the request number inside the envelope. */
export function FundingRequestOrdinal(
  presentation: Readonly<Props>,
): ReactNode {
  return (
    <MeasuredSvgText
      role="value"
      fit={{
        slotId: `requests.${presentation.index}.ordinal`,
        fieldPath: ["requests", presentation.index],
        bounds: presentation.innerBounds,
        unsupportedGeometry: presentation.tokens.sketch.shape.roughness
          ? "rough-shape"
          : undefined,
      }}
    >
      <text
        x={presentation.x + 12}
        y={presentation.top + 27}
        fill={presentation.tokens.color.highlight}
        fontSize={presentation.tokens.text.graphic.value.fontSize}
        fontFamily={presentation.tokens.text.graphic.value.fontFamily}
        fontWeight={presentation.tokens.text.graphic.value.fontWeight}
      >
        {presentation.index + 1}
      </text>
    </MeasuredSvgText>
  );
}
