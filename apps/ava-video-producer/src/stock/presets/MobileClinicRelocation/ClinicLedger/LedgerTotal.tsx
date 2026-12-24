import { ClinicFigure } from "../ClinicText/ClinicFigure";
import { ClinicLabel } from "../ClinicText/ClinicLabel";
import { getTotalRoom, type TotalName } from "./getTotalRoom";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  name: TotalName;
  label: string;
  value: string;
  /** What is counted. */
  counts: "people" | "slots";
  /** The first baseline. */
  y: number;
  /** Whether it is a part of the total above it, and so stands further in. */
  isPart: boolean;
  /** The size of the words of all totals. */
  wordsSize: FitTextSize;
};

/** Where the figure of a total and the one of a part of it stand. */
const FIGURES = {
  total: { x: 50, anchor: "start" },
  part: { x: 98, anchor: "end" },
} as const;
/** The largest figure that stays clear of the words beside it. */
const LARGEST_SIZE = 18.5;

/** One figure with its words right beside it. */
export function LedgerTotal({
  name,
  label,
  value,
  counts,
  y,
  isPart,
  wordsSize: fontSize,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <ClinicFigure
        {...(isPart ? FIGURES.part : FIGURES.total)}
        text={value}
        role="label"
        largest={LARGEST_SIZE}
        getY={() => {
          return y;
        }}
        fit={{ slotId: `ledger.${name}.value`, fieldPath: [counts] }}
      />
      <ClinicLabel room={getTotalRoom({ name, label, y, isPart, fontSize })} />
    </g>
  );
}
