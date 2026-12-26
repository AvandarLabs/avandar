import { useMemo } from "react";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMeasuredCells } from "./measuredCellHelpers";
import { OBSERVATION_CUES } from "./observationCues";
import { STAGE } from "./observationLayout/observationLayout.constants";
import { ObservationResult } from "./ObservationRows/ObservationResult";
import { StageCaption } from "./StageCaption";
import { useObservationLayout } from "./useObservationLayout";
import { WideTable } from "./WideTable/WideTable";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./WideTableToObservations.schema";
import type { ReactNode } from "react";

/** The room of the graphic's own title, over everything else. */
const TITLE_ROOM = {
  x: STAGE.left,
  width: STAGE.right - STAGE.left,
  top: 25,
  bottom: 58,
};

/** Complete validated source measurements and frame palette. */
export type Props = GraphicProps & { input: Input };

/**
 * Turns a wide table into one row for each measurement. The table stays, and
 * its cells have their turn one after the other: a cell lights up, and its row
 * appears with subject, measure, value and unit. A missing value keeps its row
 * or is left out, and both are counted.
 */
export function WideTableToObservations({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const cells = useMemo(() => {
    return getMeasuredCells(input);
  }, [input]);
  const layout = useObservationLayout({ input, cells });
  const parts = { input, frame, cells, layout, accent };
  const opacity = getCueProgress({
    frame,
    cue: 0,
    frames: reveal.duration,
    last: OBSERVATION_CUES.read,
    easing: reveal.easing,
  });
  return (
    <g opacity={opacity}>
      <StageCaption
        text={input.copy.context}
        room={TITLE_ROOM}
        step="xl"
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <WideTable {...parts} />
      <ObservationResult {...parts} />
    </g>
  );
}
