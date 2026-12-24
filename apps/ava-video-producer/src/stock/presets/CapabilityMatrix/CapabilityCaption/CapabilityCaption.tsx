import { FitText } from "../../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { CAPTION_CUE, SETUP_END } from "../capabilitySchedule";
import { useCapabilityFade } from "../useCapabilityFade";
import type { Input } from "../CapabilityMatrix.schema";
import type { ReactNode } from "react";

type CapabilityCaptionText = {
  text: Input["caption"];
  x: number;
  y: number;
  width: number;
  fontSize: 24;
  maxLines: number;
};

type Props = {
  frame: number;
  input: Input;
  caption: CapabilityCaptionText;
};
/** Displays the capability caption on its reveal cue. */
export function CapabilityCaption({
  frame,
  input,
  caption,
}: Readonly<Props>): ReactNode {
  const opacity = useCapabilityFade({
    frame,
    cue: CAPTION_CUE,
    end: SETUP_END,
    length: "hero",
  });
  return (
    <>
      <g aria-label={input.caption} opacity={opacity}>
        <FitText
          {...caption}
          fit={{
            slotId: "caption",
            fieldPath: ["caption"],
            bounds: STOCK_TEXT_CANVAS,
          }}
          breakLongWords
          normalizeWhitespace
          anchor="middle"
        />
      </g>
    </>
  );
}
