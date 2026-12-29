import { AgreementLabel } from "./AgreementLabel";
import { ConflictOutline } from "./ConflictOutline";
import { getVisitFromInput } from "./getVisitFromInput";
import { PlannerCopy } from "./PlannerCopy";
import { PlannerGrid } from "./PlannerGrid";
import { PlannerHeadings } from "./PlannerHeadings";
import { PlannerPeople } from "./PlannerPeople";
import { SupportVisit } from "./SupportVisit";
import { TakenCommitments } from "./TakenCommitments";
import { useVisitPlace } from "./useVisitPlace";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };

/**
 * A worker proposes a visit at a time that is taken. The person moves it to a
 * free one, and only then it is agreed.
 */
export function PersonLedSupportCalendar({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const visit = getVisitFromInput(input);
  const place = useVisitPlace({ visit, frame });
  return (
    <g>
      <PlannerCopy input={input} />
      <PlannerGrid input={input} />
      <PlannerHeadings input={input} />
      <ConflictOutline {...{ input, frame }} commitment={visit.commitment} />
      <TakenCommitments input={input} />
      <SupportVisit
        {...{ visit, place, frame, accent }}
        showOriginal={input.showOriginalAppointment}
      />
      <AgreementLabel {...{ input, frame }} commitment={visit.commitment} />
      <PlannerPeople {...{ visit, place, frame, accent }} />
    </g>
  );
}
