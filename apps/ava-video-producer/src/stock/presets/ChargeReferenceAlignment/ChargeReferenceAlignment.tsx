import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { ChargeAmounts } from "./ChargeAmounts";
import { KEY_COLUMN } from "./chargePlaceHelpers";
import { ContextRows } from "./ContextRows";
import { getComparisonFromInput } from "./getComparisonFromInput";
import { CHARGE_CUES } from "./getRowCue";
import { SourceHeadings } from "./SourceHeadings";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ReactNode } from "react";

/** Complete fictional source and reference comparison. */
export type Props = GraphicProps & { input: Input };

/**
 * Every field is compared first. Only two amounts of the same case are then
 * measured on one scale and subtracted.
 */
export function ChargeReferenceAlignment({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const comparison = getComparisonFromInput(input);
  const verdict = comparison.isMatched ? "matched" : "unmatched";
  return (
    <g data-comparison-matched={comparison.isMatched}>
      <SourceHeadings input={input} />
      <ContextRows {...{ input, frame, accent }} />
      {frame >= CHARGE_CUES.verdict ? (
        <FittedLabel
          text={input.copy[verdict]}
          fieldPath={["copy", verdict]}
          step="md"
          {...{ x: KEY_COLUMN.x, y: 334, bottom: 371, width: 540, maxLines: 2 }}
        />
      ) : null}
      {frame >= CHARGE_CUES.amounts ? (
        <ChargeAmounts {...{ input, frame, accent, comparison }} />
      ) : null}
      <FittedLabel
        text={input.copy.example}
        fieldPath={["copy", "example"]}
        step="3xs"
        {...{ x: KEY_COLUMN.x, y: 582, bottom: 594, width: 880, maxLines: 1 }}
      />
    </g>
  );
}
