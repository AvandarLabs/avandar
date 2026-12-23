import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LINE_PITCH } from "./revisionLayout";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

/** How the marks look at one frame. */
export type Marks = { selectedIndex: number; color: string; opacity: number };

type Props = { input: Input; marks: Marks };

/** Positions whose text the restore changes, adds or removes. */
function _getChangedPositions({
  input,
  selectedIndex,
}: Readonly<{ input: Input; selectedIndex: number }>): number[] {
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

/** One mark in the gutter beside each position that the restore changes. */
export function ChangeMarks({ input, marks }: Readonly<Props>): ReactNode {
  const { selectedIndex, color, opacity } = marks;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g opacity={opacity}>
      {_getChangedPositions({ input, selectedIndex }).map((index) => {
        return (
          <SteadyShape
            key={index}
            shape={{ kind: "path", d: `M278 ${168 + index * LINE_PITCH} h8` }}
            profile={tokens.sketch.shape}
            data-change-notch={index}
            stroke={color}
            strokeWidth={scales.stroke(tokens.stroke.heavy)}
          />
        );
      })}
    </g>
  );
}
