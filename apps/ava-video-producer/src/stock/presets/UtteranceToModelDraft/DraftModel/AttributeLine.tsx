import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getAttributeLine } from "../draftLayoutHelpers";
import { getDraftItems } from "../getDraftItems";
import { getDrawnStretches } from "../getDrawnStretches";
import { getPathFromPoints } from "../getPathFromPoints";
import { ATTRIBUTE_LINE } from "../getTransfer";
import { useDrawnShare } from "../useDrawnShare";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

/** An attribute's line leads only to the entity it is supplied for. */
export function AttributeLine({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): ReactNode {
  const { sketch, color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const progress = useDrawnShare({ frame, drawing: ATTRIBUTE_LINE });
  return getDraftItems(input)
    .filter(({ kind }) => {
      return kind === "attributes" && frame >= ATTRIBUTE_LINE.cue;
    })
    .map((item) => {
      const stretches = [getAttributeLine({ input, item })];
      const [drawn = []] = getDrawnStretches({ stretches, progress });
      return (
        <SteadyShape
          key={item.id}
          shape={{ kind: "path", d: getPathFromPoints(drawn) }}
          profile={sketch.shape}
          data-attribute-attachment={item.entityId}
          stroke={color.highlight}
          strokeWidth={strokeWidth}
        />
      );
    });
}
