import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXTRACTION_CUES } from "./extractionCueHelpers";
import { STAGE } from "./layout/layout.constants";
import { ResultTable } from "./ResultTable/ResultTable";
import { TableChecks } from "./ResultTable/TableChecks";
import { LitSource } from "./SourceSections/LitSource";
import { SourceSections } from "./SourceSections/SourceSections";
import { StageCaption } from "./StageCaption";
import { TravelingValues } from "./TravelingValues/TravelingValues";
import { useTableLayout } from "./useTableLayout";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

/** The room of the graphic's own title, over everything else. */
const TITLE_ROOM = {
  x: STAGE.left,
  width: STAGE.right - STAGE.left,
  top: 25,
  bottom: 58,
};

/** Complete validated repeated blocks and shared frame palette. */
export type Props = GraphicProps & { input: Input };

/**
 * Reads a table out of sections that repeat the same fields. The sections
 * stay as they are. Each one has its turn to fill the row beside it, by field
 * and not by order, and what a section does not say stays dashed in its cell.
 */
export function RepeatingBlocksToTable(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const layout = useTableLayout(input);
  const parts = { input, frame, layout, accent };
  const opacity = getCueProgress({
    frame,
    cue: 0,
    frames: reveal.duration,
    last: EXTRACTION_CUES.read,
    easing: reveal.easing,
  });
  return (
    <g opacity={opacity}>
      <StageCaption
        text={input.copy.context}
        room={TITLE_ROOM}
        step="xl"
        field="context"
      />
      <StageCaption
        text={input.copy.source}
        room={layout.captions.source}
        step="xs"
        field="source"
      />
      <LitSource {...parts} />
      <SourceSections {...{ input, layout, accent }} />
      <ResultTable {...parts} />
      <TableChecks {...parts} />
      <TravelingValues {...parts} />
    </g>
  );
}
