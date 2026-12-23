import { FitText } from "../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Props } from "./QualifyApparentConflict";
import type { ReactNode } from "react";

const QUALIFIER_FIT = {
  slotId: "qualifier",
  fieldPath: ["qualifier"],
  bounds: STOCK_TEXT_CANVAS,
};

/** The joining language and qualifier follow the completed context split. */
export function ContextQualifier({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const resolution = motion.ramp(frame, 96, motion.scale(24));
  return (
    <>
      <g opacity={resolution}>
        <FitText
          text={input.connectorLabel}
          fit={{
            slotId: "connectorLabel",
            fieldPath: ["connectorLabel"],
            bounds: STOCK_TEXT_CANVAS,
          }}
          x={480}
          y={460}
          width={840}
          fontSize={18}
          maxLines={1}
          anchor="middle"
          color={tokens.color.positive}
          breakLongWords
          normalizeWhitespace
        />
      </g>
      <g data-qualifier="true" opacity={resolution}>
        <FitText
          text={input.qualifier}
          fit={QUALIFIER_FIT}
          x={480}
          y={502}
          width={840}
          fontSize={20}
          maxLines={3}
          anchor="middle"
          breakLongWords
          normalizeWhitespace
        />
      </g>
    </>
  );
}
