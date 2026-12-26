import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./FictionalConflictGlobe.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/**
 * The qualifier, symbol meaning and authored total stay present through
 * rotation.
 */
export function GlobeCopy({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <FitText
        fit={{ slotId: "scenarioCaption", fieldPath: ["scenarioCaption"] }}
        text={input.scenarioCaption}
        x={50}
        y={45}
        width={850}
        fontSize={16}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        fit={{ slotId: "markerMeaning", fieldPath: ["markerMeaning"] }}
        text={input.markerMeaning}
        x={50}
        y={550}
        width={720}
        fontSize={16}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        fit={{ slotId: "incidents.count", fieldPath: ["incidents"] }}
        text={`${input.incidents.length} ×`}
        x={890}
        y={550}
        width={100}
        fontSize={24}
        maxLines={1}
        anchor="end"
        color={tokens.color.textMuted}
        normalizeWhitespace
      />
    </g>
  );
}
