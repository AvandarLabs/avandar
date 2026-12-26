import { propEq } from "@avandar/utils";
import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGroupTransfer, getTransfers } from "../ledgerScheduleHelpers";
import { ProseSemanticRoles } from "../ProseSemanticRoles";
import { getProseFragmentSpans } from "../sentenceLayout";
import { EmptyFields } from "./EmptyFields";
import { LedgerCard } from "./LedgerCard";
import { MeasureGroup } from "./MeasureGroup";
import type { SentenceGlyph } from "../getSentenceGlyphsFromInput";
import type { Point } from "../ledgerLayout.constants";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ProseSemanticRole } from "../ProseSemanticRoles";
import type { FieldType } from "../useFieldType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  glyphs: readonly SentenceGlyph[];
  type: FieldType;
};

/** From the last line of the sentence to the cards that leave it. */
const START_GAP = 19;

/** Where a role's card shows: under its first letter, below the sentence. */
function _getStart({
  input,
  role,
  glyphs,
}: Readonly<
  Pick<Props, "input" | "glyphs"> & { role: ProseSemanticRole }
>): Point {
  const span = getProseFragmentSpans(input).find(propEq("role", role));
  const letter = glyphs.find(({ end, text }) => {
    return end > (span?.start ?? 0) && text.trim() !== "";
  });
  const lowest = glyphs.reduce((most, { y }) => {
    return Math.max(most, y);
  }, 0);
  return { x: letter?.x ?? 0, y: lowest + START_GAP };
}

/** The row of fields, and the parts of the sentence that fill them. */
export function LedgerFields({
  input,
  frame,
  accent,
  glyphs,
  type,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("emphasis");
  const transfers = getTransfers(input);
  const group = getGroupTransfer(input);
  const { height, columns } = type;
  return (
    <>
      <EmptyFields {...{ frame, accent, height, columns }} />
      {frame >= group.cue ? (
        <MeasureGroup
          {...{ height, columns, strokeWidth }}
          stroke={accent}
          opacity={getCueProgress({
            ...{ frame, ...group },
            last: group.cue + group.frames,
            easing: motion.reveal.easing,
          })}
        />
      ) : undefined}
      {ProseSemanticRoles.values
        .filter((role) => {
          return frame >= transfers[role].cue;
        })
        .map((role) => {
          const start = _getStart({ input, role, glyphs });
          const transfer = transfers[role];
          const card = { input, role, frame, accent, type, transfer, start };
          return <LedgerCard key={role} {...card} />;
        })}
    </>
  );
}
