import { LabelSlots } from "../../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../../primitives/StockRect";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../../../textFit/textFit.types";
import type { useRecognitionExchangePresentation } from "../useRecognitionExchangePresentation";
import type { ReactNode } from "react";
/** A spoken acknowledgment's corner before the corner style scales it. */
const SPOKEN_CORNER = 20;
/** A written acknowledgment's corner before the corner style scales it. */
const WRITTEN_CORNER = 2;
type Props = Pick<
  ReturnType<typeof useRecognitionExchangePresentation>,
  "peer" | "tokens" | "scales" | "input"
> & { children: ReactNode };

function _getLabelFit({
  tokens,
  container,
}: Readonly<{
  tokens: Props["tokens"];
  container: TextFitContainer;
}>): TextFitHint {
  return {
    slotId: "acknowledgment.text",
    fieldPath: ["acknowledgment", "text"],
    container,
    unsupportedGeometry: tokens.sketch.box.roughness ? "rough-box" : undefined,
  };
}

/** Renders the acknowledgment backdrop, decoration, and text. */
export function AcknowledgmentBox(options: Readonly<Props>): ReactNode {
  const { scales, input, tokens, peer, children } = options;
  const radius = scales.corner(
    input.acknowledgment.form === "spoken" ? SPOKEN_CORNER : WRITTEN_CORNER,
  );
  const container = {
    left: 310,
    top: 30,
    width: 590,
    height: 90,
    stroke: 0.5,
    radius,
  };
  return (
    <>
      <StockRect
        data-acknowledgment-box="true"
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={radius}
        stroke={peer}
        fill={tokens.color.surface}
      />
      {children}
      <LabelSlots
        fits={[_getLabelFit({ tokens, container })]}
        labels={[[input.acknowledgment.text, 330, 55, 550, 18, 3]]}
      />
    </>
  );
}
