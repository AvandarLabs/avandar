import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { countWideTableOmittedCells } from "./WideTableToObservationsTextGeometry";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; slots: readonly TextSlot[] };

const HEADING_IDS = [
  "headings.subject",
  "headings.measure",
  "headings.value",
  "headings.unit",
] as const;

const LEDGER_IDS = ["ledger.omitted"] as const;

/**
 * Explicit long-table headings and a persistent missing-cell omission ledger.
 */
export function WideLedgerCaptions({
  input,
  frame,
  slots,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const omitted = countWideTableOmittedCells(input);
  const headingId = frame < 111 ? "copy.source" : "copy.result";
  return (
    <g>
      <CheckedLabels slots={slots} ids={["copy.context", headingId]} />
      <g opacity={motion.ramp(frame, 111, motion.scale(10))}>
        <CheckedLabels slots={slots} ids={HEADING_IDS} />
        <g data-omitted={omitted}>
          <CheckedLabels slots={slots} ids={LEDGER_IDS} />
        </g>
      </g>
    </g>
  );
}
