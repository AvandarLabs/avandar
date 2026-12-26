import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRelationLine } from "../draftLayoutHelpers";
import { getDrawnStretches } from "../getDrawnStretches";
import { getPathFromPoints } from "../getPathFromPoints";
import { ARROW } from "../getTransfer";
import { useDrawnShare } from "../useDrawnShare";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };

/** The parts of the arrow that are drawn so far, as paths. */
function _getDrawnArrow({
  input,
  progress,
}: Readonly<{ input: Input; progress: number }>): {
  line: string;
  head?: string;
  hinge?: string;
} {
  const { stretches, head, hinge } = getRelationLine(input);
  const drawn = getDrawnStretches({ stretches, progress });
  // The word stands beside the middle of its line, which is drawn by then.
  const [tie] = hinge
    ? getDrawnStretches({
        stretches: [hinge],
        progress: Math.max(0, 2 * progress - 1),
      })
    : [];
  const tip = stretches.at(-1)?.at(-1);
  return {
    line: drawn.map(getPathFromPoints).join(" "),
    head:
      tip && progress >= 1
        ? getPathFromPoints([head[0], tip, head[1]])
        : undefined,
    hinge: tie ? getPathFromPoints(tie) : undefined,
  };
}

/**
 * The arrow between both things. It follows the declared direction and waits
 * until both of them and their relation can be read.
 */
export function RelationArrow({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const progress = useDrawnShare({ frame, drawing: ARROW });
  const strokeWidth = useCappedStroke("default");
  if (frame < ARROW.cue) {
    return null;
  }
  const [{ fromEntityId, toEntityId }] = input.draft.relationships;
  const { source, target } = getRelationLine(input);
  const { line, head, hinge } = _getDrawnArrow({ input, progress });
  const paint = { profile: sketch.shape, stroke: accent, strokeWidth };
  return (
    <g>
      <SteadyShape
        {...paint}
        shape={{ kind: "path", d: line }}
        data-relation-arrow="true"
        data-from={fromEntityId}
        data-to={toEntityId}
        data-source-coordinate={source}
        data-target-coordinate={target}
      />
      {head ? (
        <SteadyShape
          {...paint}
          shape={{ kind: "path", d: head }}
          data-direction-head="true"
        />
      ) : undefined}
      {hinge ? (
        <SteadyShape
          {...paint}
          shape={{ kind: "path", d: hinge }}
          data-relation-hinge="true"
        />
      ) : undefined}
    </g>
  );
}
