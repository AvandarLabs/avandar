import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BaselineCount } from "./BaselineCount";
import { CohortLane } from "./CohortLane/CohortLane";
import { CohortLegend } from "./CohortLegend";
import { getDoseCohortTextSlots } from "./getDoseCohortTextSlots/getDoseCohortTextSlots";
import { SceneLabel } from "./SceneLabel";
import { VisitHeader } from "./VisitHeader";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** Visit arches pass over a fixed set of identity lanes. */
export function DoseCohortReturnPaths({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getDoseCohortTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <SceneLabel slotId="sceneLabel" />
        <SceneLabel slotId="copy.baseline" />
        <BaselineCount count={input.participants.length} />
        {input.visits.map((visit, index) => {
          return (
            <VisitHeader
              key={visit.id}
              input={input}
              visit={visit}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
        {input.participants.map((participant, index) => {
          return (
            <CohortLane
              key={participant.id}
              input={input}
              participant={participant}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <CohortLegend input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
