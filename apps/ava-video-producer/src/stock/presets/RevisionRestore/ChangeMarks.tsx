import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LINE_PITCH } from "./revisionLayoutHelpers";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = { input: Input; selectedIndex: number };

/** Positions whose text the restore changes, adds or removes. */
function _getChangedPositions({
  input,
  selectedIndex,
}: Readonly<Props>): number[] {
  const previous = input.revisions.at(-1)!.content;
  const selected = input.revisions[selectedIndex].content;
  return Array.from(
    { length: Math.max(previous.length, selected.length) },
    (_, index) => {
      return index;
    },
  ).filter((index) => {
    return previous[index] !== selected[index];
  });
}

/** One mark in the gutter beside each position that the restore changed. */
export function ChangeMarks({
  input,
  selectedIndex,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      {_getChangedPositions({ input, selectedIndex }).map((index) => {
        return (
          <SteadyShape
            key={index}
            shape={{ kind: "path", d: `M278 ${168 + index * LINE_PITCH} h8` }}
            profile={tokens.sketch.shape}
            data-change-notch={index}
            stroke={tokens.color.highlight}
            strokeWidth={scales.stroke(tokens.stroke.heavy)}
          />
        );
      })}
    </g>
  );
}
