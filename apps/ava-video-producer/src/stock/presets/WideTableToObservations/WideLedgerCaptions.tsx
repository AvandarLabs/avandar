import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ledgerMessage,
  headingMessages,
} from "./WideTableToObservations.controls";
import type { Input } from "./WideTableToObservations.schema";
import type { ComponentProps, ReactNode } from "react";
/** Inputs for WideLedgerCaptions. */
type Props = { input: Input; frame: number };
/** How many missing cells the ledger records as omitted. */
function _countOmittedCells(input: Input): number {
  return input.missingPolicy === "omit-with-ledger"
    ? input.subjects.reduce((total, subject) => {
        return (
          total +
          subject.values.filter(({ value }) => {
            return value === null;
          }).length
        );
      }, 0)
    : 0;
}

function _getLedgerColumnLabels(): ComponentProps<typeof LabelSlots> {
  return {
    fits: Object.keys(headingMessages).map((key) => {
      return {
        slotId: `heading.${key}`,
        fieldPath: ["measures"],
      };
    }),
    labels: Object.values(headingMessages).map((message, index) => {
      return [
        message.message,
        62 + [0, 218, 440, 650][index],
        130,
        [180, 200, 190, 186][index],
        12,
        1,
      ];
    }),
  };
}

/**
 * Explicit long-table headings and a persistent missing-cell omission ledger.
 */
export function WideLedgerCaptions(props: Readonly<Props>): ReactNode {
  const { input, frame } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const omitted = _countOmittedCells(input);
  const heading = frame < 111 ? "source" : "result";
  const omissionCaption = `${ledgerMessage.message}: ${omitted}`;
  return (
    <g>
      <LabelSlots
        fits={[
          { slotId: "copy.context", fieldPath: ["copy", "context"] },
          { slotId: `copy.${heading}`, fieldPath: ["copy", heading] },
        ]}
        labels={[
          [input.copy.context, 52, 40, 856, 18, 2],
          [input.copy[heading], 52, 96, 856, 14, 2],
        ]}
      />
      <g opacity={motion.ramp(frame, 111, motion.scale(10))}>
        <LabelSlots {..._getLedgerColumnLabels()} />
        <g data-omitted={omitted}>
          <LabelSlots
            fits={[{ slotId: "omission.count", fieldPath: ["missingPolicy"] }]}
            labels={[[omissionCaption, 52, 570, 856, 14, 1]]}
          />
        </g>
      </g>
    </g>
  );
}
