import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SLAB } from "./foundationGeometry";
import type { Input } from "./SharedFoundation.schema";
import type { ReactNode } from "react";
/** Inputs for FoundationCopy. */
type Props = { input: Input };
/** The base's label and its one shared phrase, in their final place. */
export function FoundationCopy({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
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
        <FitText
          text={input.sharedPrinciple}
          fit={{
            slotId: "sharedPrinciple",
            fieldPath: ["sharedPrinciple"],
            bounds: SLAB,
          }}
          x={480}
          y={460}
          width={760}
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
