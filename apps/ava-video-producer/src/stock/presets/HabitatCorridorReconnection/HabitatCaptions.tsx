import { isDefined } from "@avandar/utils";
import { HabitatCaptionSlots } from "./HabitatCaptionSlots/HabitatCaptionSlots";
import type { Input } from "./HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

/** Inputs for HabitatCaptions. */
type Props = { input: Input };

function _createHabitatCaptions(input: Input) {
  const { copy, corridor, decision } = input;
  return [
    _createCaption(["copy", "map"], copy.map, [32, 30, 500, 2]),
    _createCaption(
      ["copy", decision.stage],
      copy[decision.stage],
      [650, 30, 278, 3],
    ),
    _createCaption(["corridor", "label"], corridor.label, [300, 137, 360, 3]),
    _createCaption(
      ["corridor"],
      `${corridor.lengthM} × ${corridor.widthM}`,
      [300, 190, 360, 2],
    ),
    _createCaption(["copy", "lengthUnit"], copy.lengthUnit, [680, 190, 248, 1]),
    _createCaption(["copy", "crossing"], copy.crossing, [270, 221, 420, 1]),
    _createCaption(["copy", "barrier"], copy.barrier, [350, 394, 260, 3]),
    _createCaption(["copy", "disclaimer"], copy.disclaimer, [32, 588, 896, 1]),
    input.showIllustrativeTraversal
      ? _createCaption(["copy", "traversal"], copy.traversal, [32, 441, 896, 1])
      : undefined,
  ].filter(isDefined);
}

function _createCaption(
  fieldPath: readonly string[],
  text: string,
  [x, y, width, maxLines]: readonly [number, number, number, number],
) {
  return { fieldPath, text, x, y, width, maxLines };
}

/** Visible plan status and qualifications stay tied to authored content. */
export function HabitatCaptions({ input }: Readonly<Props>): ReactNode {
  const labels = _createHabitatCaptions(input);
  return (
    <g>
      <HabitatCaptionSlots labels={labels} />
    </g>
  );
}
