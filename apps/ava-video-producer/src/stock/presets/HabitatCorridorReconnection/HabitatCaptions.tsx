import { isDefined } from "@avandar/utils";
import { HabitatCaptionSlots } from "./HabitatCaptionSlots/HabitatCaptionSlots";
import type { Input } from "./HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

/** Inputs for HabitatCaptions. */
type Props = { input: Input };

function _createCaption({
  fieldPath,
  text,
  placement,
}: Readonly<{
  fieldPath: readonly string[];
  text: string;
  placement: readonly [number, number, number, number];
}>) {
  const [x, y, width, maxLines] = placement;
  return { fieldPath, text, x, y, width, maxLines };
}

function _createCorridorCaptions(input: Input) {
  const { copy, corridor } = input;
  return [
    _createCaption({
      fieldPath: ["corridor", "label"],
      text: corridor.label,
      placement: [300, 137, 360, 3],
    }),
    _createCaption({
      fieldPath: ["corridor"],
      text: `${corridor.lengthM} × ${corridor.widthM}`,
      placement: [300, 190, 360, 2],
    }),
    _createCaption({
      fieldPath: ["copy", "lengthUnit"],
      text: copy.lengthUnit,
      placement: [680, 190, 248, 1],
    }),
    _createCaption({
      fieldPath: ["copy", "crossing"],
      text: copy.crossing,
      placement: [270, 221, 420, 1],
    }),
    _createCaption({
      fieldPath: ["copy", "barrier"],
      text: copy.barrier,
      placement: [350, 394, 260, 3],
    }),
  ];
}

function _createHabitatCaptions(input: Input) {
  const { copy, decision } = input;
  return [
    _createCaption({
      fieldPath: ["copy", "map"],
      text: copy.map,
      placement: [32, 30, 500, 2],
    }),
    _createCaption({
      fieldPath: ["copy", decision.stage],
      text: copy[decision.stage],
      placement: [650, 30, 278, 3],
    }),
    ..._createCorridorCaptions(input),
    _createCaption({
      fieldPath: ["copy", "disclaimer"],
      text: copy.disclaimer,
      placement: [32, 588, 896, 1],
    }),
    input.showIllustrativeTraversal
      ? _createCaption({
          fieldPath: ["copy", "traversal"],
          text: copy.traversal,
          placement: [32, 441, 896, 1],
        })
      : undefined,
  ].filter(isDefined);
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
