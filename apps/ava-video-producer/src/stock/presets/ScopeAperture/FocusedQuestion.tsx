import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Props as ApertureProps } from "./ScopeAperture";
import type { ReactNode } from "react";

type Props = ApertureProps & { aperture: TextFitContainer };

function _createQuestionFit(container: TextFitContainer) {
  return {
    slotId: "focusedQuestion",
    fieldPath: ["focusedQuestion"],
    container,
  };
}

/**
 * The narrower question and boundary label appear within the final aperture.
 */
export function FocusedQuestion({
  frame,
  input,
  accent,
  aperture,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      {/* The fixed question uses the aperture's settled box. */}
      <g
        data-focused-question="true"
        opacity={motion.ramp(frame, 84, motion.scale(24))}
      >
        <FitText
          fit={_createQuestionFit(aperture)}
          text={input.focusedQuestion}
          x={480}
          y={198}
          width={420}
          fontSize={20}
          maxLines={4}
          anchor="middle"
          breakLongWords
          normalizeWhitespace
        />
      </g>
      <g opacity={motion.reveal(frame, 96)}>
        <FitText
          fit={{ slotId: "insideLabel", fieldPath: ["insideLabel"] }}
          text={input.insideLabel}
          x={480}
          y={138}
          width={430}
          fontSize={14}
          maxLines={1}
          anchor="middle"
          color={accent}
          breakLongWords
          normalizeWhitespace
        />
      </g>
    </>
  );
}
