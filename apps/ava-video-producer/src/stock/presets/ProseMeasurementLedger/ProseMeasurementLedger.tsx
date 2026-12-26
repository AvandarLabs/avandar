import { LedgerFields } from "./LedgerFields/LedgerFields";
import { GROUP_PADDING, ROW_Y } from "./ledgerLayout.constants";
import { LedgerNotes } from "./LedgerNotes/LedgerNotes";
import { ProseHeadings } from "./ProseHeadings";
import { SentenceSpans } from "./SentenceSpans/SentenceSpans";
import { useFieldType } from "./useFieldType";
import { useProseSentenceLayout } from "./useProseSentenceLayout";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

/** Complete validated authored content and frame palette. */
export type Props = GraphicProps & { input: Input };

/**
 * Every part of a sentence drops into its field while the sentence stays
 * whole, and a number keeps its qualifier and its unit.
 */
export function ProseMeasurementLedger({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const sentence = useProseSentenceLayout(input);
  const type = useFieldType(input);
  if (!sentence) {
    return null;
  }
  const scene = { input, frame, accent };
  const rowBottom = ROW_Y + type.height + GROUP_PADDING;
  return (
    <g data-method={input.method} data-review={input.reviewState}>
      <ProseHeadings {...{ copy: input.copy, frame, rowBottom }} />
      <SentenceSpans {...scene} {...sentence} />
      <LedgerFields {...scene} glyphs={sentence.glyphs} type={type} />
      <LedgerNotes {...{ ...scene, rowBottom }} />
    </g>
  );
}
