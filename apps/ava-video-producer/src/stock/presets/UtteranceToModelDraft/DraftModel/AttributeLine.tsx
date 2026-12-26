import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getAttributeLine } from "../draftLayout";
import { getDraftItems } from "../getDraftItems";
import { getPathFromPoints } from "../getPathFromPoints";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

/** An attribute's line leads only to the entity it is supplied for. */
export function AttributeLine({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): ReactNode {
  const { sketch, color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("default");
  return getDraftItems(input)
    .filter(({ kind }) => {
      return kind === "attributes";
    })
    .map((item) => {
      return (
        <SteadyShape
          key={item.id}
          shape={{
            kind: "path",
            d: getPathFromPoints(getAttributeLine({ input, item })),
          }}
          profile={sketch.shape}
          data-attribute-attachment={item.entityId}
          opacity={motion.ramp(frame, 75, motion.scale(30))}
          stroke={color.highlight}
          strokeWidth={strokeWidth}
        />
      );
    });
}
