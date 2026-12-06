import { SceneLabel } from "./SceneLabel";
import type { Input } from "./StormwaterStorageSpill.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Paints the event and decision captions for StormwaterStorageSpill. */
export function StormwaterHeader({ input }: Readonly<Props>): ReactNode {
  const labels = [
    [input.boundary.locationLabel, ["boundary", "locationLabel"], 55, 34, 420],
    [input.boundary.periodLabel, ["boundary", "periodLabel"], 500, 34, 405],
    [input.decision.actorLabel, ["decision", "actorLabel"], 55, 78, 400],
    [input.decision.actionLabel, ["decision", "actionLabel"], 500, 78, 405],
    [input.copy.inflow, ["copy", "inflow"], 500, 145, 215],
  ] as const;
  return (
    <>
      {labels.map(([text, fieldPath, x, y, width]) => {
        const slotId = fieldPath.join(".");
        return (
          <SceneLabel
            key={slotId}
            {...{ text, x, y, width, fit: { slotId, fieldPath } }}
          />
        );
      })}
    </>
  );
}
