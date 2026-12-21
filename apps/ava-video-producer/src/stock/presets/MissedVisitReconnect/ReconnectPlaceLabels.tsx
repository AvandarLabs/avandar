import { SceneLabel } from "./SceneLabel";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Paints the fixed scene and place labels. */
export function ReconnectPlaceLabels({ input }: Readonly<Props>): ReactNode {
  return (
    <>
      <SceneLabel
        fit={{ slotId: "sceneLabel", fieldPath: ["sceneLabel"] }}
        text={input.sceneLabel}
        x={32}
        y={30}
        width={700}
      />
      <SceneLabel
        fit={{ slotId: "places.homeLabel", fieldPath: ["places", "homeLabel"] }}
        text={input.places.homeLabel}
        x={32}
        y={75}
        width={230}
      />
      <SceneLabel
        fit={{
          slotId: "places.calendarLabel",
          fieldPath: ["places", "calendarLabel"],
        }}
        text={input.places.calendarLabel}
        x={485}
        y={75}
        width={220}
      />
      <SceneLabel
        fit={{
          slotId: "places.clinicLabel",
          fieldPath: ["places", "clinicLabel"],
        }}
        text={input.places.clinicLabel}
        x={745}
        y={75}
        width={185}
      />
    </>
  );
}
