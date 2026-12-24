import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BaselineGate } from "./BaselineGate";
import { CohortLegend } from "./CohortLegend";
import { CohortRows } from "./CohortRows";
import { CohortTitles } from "./CohortTitles";
import { getCohortSchedule } from "./getCohortSchedule";
import { getIntroOpacity } from "./getIntroOpacity";
import { VisitColumn } from "./VisitColumn";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * The same people go through visit after visit, each in their own row. A
 * missed visit stays missed when its person is back at the next one, and
 * every fraction counts the whole cohort.
 */
export function DoseCohortReturnPaths({
  frame,
  accent,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { visits, participants } = input;
  const numPeople = participants.length;
  const numVisits = visits.length;
  const schedule = getCohortSchedule({ numVisits, numPeople, motion });
  return (
    <>
      <g opacity={getIntroOpacity({ frame, motion })}>
        <CohortTitles input={input} />
        <BaselineGate numPeople={numPeople} />
        <CohortLegend input={input} />
      </g>
      {visits.map((visit, index) => {
        return (
          <VisitColumn
            key={visit.id}
            {...{ input, index, frame, accent }}
            cues={schedule[index]}
          />
        );
      })}
      <CohortRows {...{ input, frame, accent, schedule }} graphicId={id} />
    </>
  );
}
