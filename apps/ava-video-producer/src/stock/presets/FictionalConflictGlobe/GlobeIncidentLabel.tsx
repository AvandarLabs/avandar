import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GlobeCheckedLabel } from "./GlobeCheckedLabel";
import type { Input } from "./FictionalConflictGlobe.schema";
import type { ReactNode } from "react";

type Props = {
  incident: Input["incidents"][number];
  index: number;
  visible: boolean;
  accent: string;
};

/** Fixed callouts retain separate identities even at coincident coordinates. */
export function GlobeIncidentLabel({
  incident,
  index,
  visible,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  return (
    <g
      data-incident-label={incident.id}
      opacity={visible ? 1 : atomic.opacity["45"]}
    >
      <GlobeCheckedLabel slotId={`incidents.${index}.index`} color={accent} />
      <GlobeCheckedLabel slotId={`incidents.${index}.label`} />
    </g>
  );
}
