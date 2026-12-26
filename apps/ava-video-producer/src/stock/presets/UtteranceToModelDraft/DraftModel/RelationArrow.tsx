import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRelationLine } from "../draftLayout";
import { getPathFromPoints } from "../getPathFromPoints";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

/** The arrow between both things follows the declared direction. */
export function RelationArrow({
  frame,
  input,
  accent,
}: Readonly<{ frame: number; input: Input; accent: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("default");
  const [{ fromEntityId, toEntityId }] = input.draft.relationships;
  const { stretches, head, hinge, source, target } = getRelationLine(input);
  const tip = stretches.at(-1)!.at(-1)!;
  const line = { profile: sketch.shape, stroke: accent, strokeWidth };
  return (
    <g opacity={motion.ramp(frame, 75, motion.scale(30))}>
      <SteadyShape
        {...line}
        shape={{ kind: "path", d: stretches.map(getPathFromPoints).join(" ") }}
        data-relation-arrow="true"
        data-from={fromEntityId}
        data-to={toEntityId}
        data-source-coordinate={source}
        data-target-coordinate={target}
      />
      <SteadyShape
        {...line}
        shape={{ kind: "path", d: getPathFromPoints([head[0], tip, head[1]]) }}
        data-direction-head="true"
      />
      {hinge ? (
        <SteadyShape
          {...line}
          shape={{ kind: "path", d: getPathFromPoints(hinge) }}
          data-relation-hinge="true"
        />
      ) : undefined}
    </g>
  );
}
