import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { SHADE_CUES } from "../shadeCues.constants";
import { useLabelStacks } from "../useLabelStacks/useLabelStacks";
import { ShadeKey } from "./ShadeKey";
import type { ShadeRow } from "../getShadeLayoutFromInput";
import type { Input } from "../StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; rows: readonly ShadeRow[] };

const { nameWidth, stageWidth } = SHADE_PLACES.keys;

/**
 * The installations under the bar of their site, each with the color of its
 * strip, and once per site whether they are proposed or installed.
 */
export function ShadeKeys({ input, frame, rows }: Readonly<Props>): ReactNode {
  const { installations, copy, decision } = input;
  const keys = rows.flatMap((row) => {
    return row.keys.map(({ index, y }, line) => {
      return { index, y, isFirst: line === 0 };
    });
  });
  const names = keys.map(({ index, y }) => {
    const labels = [[installations[index].label]];
    return { rows: labels, width: nameWidth, y: y + 14, bottom: y + 31 };
  });
  const stages = names.map((stack) => {
    return { ...stack, rows: [[copy[decision.stage]]], width: stageWidth };
  });
  const rooms = useLabelStacks([...names, ...stages]);
  const { sites: cue, growth: last } = SHADE_CUES;
  return (
    <CueFadeIn {...{ frame, cue, last }} step="press">
      {keys.map(({ index, y, isFirst }, key) => {
        const [stage] = rooms[keys.length + key];
        return (
          <ShadeKey
            key={installations[index].id}
            {...{ input, index, y }}
            name={rooms[key][0]}
            stage={isFirst ? stage : undefined}
          />
        );
      })}
    </CueFadeIn>
  );
}
