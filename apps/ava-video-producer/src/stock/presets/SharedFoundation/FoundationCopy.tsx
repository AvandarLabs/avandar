import { FitText } from "../../primitives/FitText/FitText";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SLAB } from "./foundationGeometry";
import type { Input } from "./SharedFoundation.schema";
import type { ReactNode } from "react";
/** Inputs for FoundationCopy. */
type Props = { input: Input };

const PRINCIPLE_SIZE = 20;
/** Between the phrase and the lower edge, half of which is inside. */
const EDGE_ROOM = 10;
/** The base's label and its one shared phrase, in their final place. */
export function FoundationCopy({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const edge = scales.stroke(tokens.stroke.emphasis) / 2;
  return (
    <>
      <FitText
        text={input.foundationLabel}
        fit={{
          slotId: "foundationLabel",
          fieldPath: ["foundationLabel"],
          bounds: SLAB,
        }}
        x={480}
        y={420}
        width={760}
        fontSize={16}
        maxLines={1}
        anchor="middle"
        color={tokens.color.positive}
        breakLongWords
        normalizeWhitespace
      />
      <g data-shared-principle="true">
        <LabelInRoom
          text={input.sharedPrinciple}
          fit={{
            slotId: "sharedPrinciple",
            fieldPath: ["sharedPrinciple"],
            bounds: SLAB,
          }}
          x={480}
          y={460}
          width={760}
          bottom={SLAB.y + SLAB.height - edge - EDGE_ROOM}
          fontSize={PRINCIPLE_SIZE}
          maxLines={3}
          anchor="middle"
        />
      </g>
    </>
  );
}
