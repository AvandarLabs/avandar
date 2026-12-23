import { useMemo } from "react";
import { HILL_COPY } from "./ContourLabel/contourCopy.constants";
import { ContourLabel } from "./ContourLabel/ContourLabel";
import type { Input } from "./ContourSedimentRetention.schema";
import type { ReactNode } from "react";

type Props = Readonly<Pick<Input, "boundary" | "decision">>;

/** What the picture shows and who acts in it, in one size over the hill. */
export function HillNames({ boundary, decision }: Props): ReactNode {
  const names = useMemo(() => {
    return [...Object.values(boundary), ...Object.values(decision)];
  }, [boundary, decision]);
  return (
    <>
      <ContourLabel
        slotId="boundary.slopeLabel"
        text={boundary.slopeLabel}
        peers={names}
        place={HILL_COPY.slope}
      />
      <ContourLabel
        slotId="boundary.periodLabel"
        text={boundary.periodLabel}
        peers={names}
        place={HILL_COPY.period}
      />
      <ContourLabel
        slotId="decision.actorLabel"
        text={decision.actorLabel}
        peers={names}
        place={HILL_COPY.actor}
      />
      <ContourLabel
        slotId="decision.actionLabel"
        text={decision.actionLabel}
        peers={names}
        place={HILL_COPY.action}
      />
    </>
  );
}
