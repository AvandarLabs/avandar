import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StateGlyph } from "./StateGlyph";
import type { Input } from "../ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  state: string;
  index: number;
  y: number;
  input: Input;
  accent: string;
};
/** Registered equality is judged while missing observations stay unobserved. */
export function ComparisonVerdict({
  item,
  state,
  index,
  y,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const field =
    state === "unobserved"
      ? "untested"
      : state === "match"
        ? "match"
        : "mismatch";
  return (
    <g data-verdict={item.observed === null ? undefined : item.id}>
      <LabelSlots
        fits={[
          {
            slotId: `tests.${index}.labels.${field}`,
            fieldPath: ["labels", field],
          },
        ]}
        labels={[[input.labels[field], 45, y + 96, 220, 12, 3]]}
      />
      {input.showStateGlyphs ? (
        <StateGlyph state={state} y={y} accent={accent} />
      ) : undefined}
    </g>
  );
}
