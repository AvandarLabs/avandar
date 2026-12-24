import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useAliquotStrokes } from "./useAliquotStrokes";
import type { AliquotFocus } from "./getAliquotFocus";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = {
  aliquots: Input["aliquots"];
  /** The center of each tube, the parent first. */
  tubeXs: readonly number[];
  focus: AliquotFocus | undefined;
};

const RAIL_Y = 124;
const TUBE_TOP = 140;

/** One branch, from where the one before it left the rail. */
function _getBranch({
  parentX,
  childXs,
  index,
}: Readonly<{
  parentX: number;
  childXs: readonly number[];
  index: number;
}>): string {
  const from =
    index === 0
      ? `M${parentX} ${TUBE_TOP} V${RAIL_Y}`
      : `M${childXs[index - 1]} ${RAIL_Y}`;
  return `${from} H${childXs[index]} V${TUBE_TOP}`;
}

/**
 * The bracket that ties every child to the one parent specimen. The branch of
 * the child that is filling is drawn over it in the active color. It stands
 * for the bookkeeping relationship, not for a path the liquid takes.
 */
export function AliquotLineage({
  aliquots,
  tubeXs: [parentX, ...childXs],
  focus,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useAliquotStrokes();
  const profile = tokens.sketch.shape;
  return (
    <g>
      {aliquots.map(({ id }, index) => {
        const d = _getBranch({ parentX, childXs, index });
        return (
          <g key={id} data-lineage={id}>
            <SteadyShape
              shape={{ kind: "path", d }}
              profile={profile}
              stroke={tokens.color.line}
              strokeWidth={strokes.lineage}
            />
          </g>
        );
      })}
      {focus ? (
        <g
          data-active-lineage={aliquots[focus.child].id}
          opacity={focus.childOpacity}
        >
          <SteadyShape
            shape={{
              kind: "path",
              d: `M${parentX} ${TUBE_TOP} V${RAIL_Y} H${childXs[focus.child]} V${TUBE_TOP}`,
            }}
            profile={profile}
            stroke={tokens.color.accentAlt}
            strokeWidth={strokes.activeLineage}
            strokeLinejoin="round"
          />
        </g>
      ) : undefined}
    </g>
  );
}
