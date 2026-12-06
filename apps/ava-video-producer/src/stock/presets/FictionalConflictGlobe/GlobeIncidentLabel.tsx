import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./FictionalConflictGlobe.schema";
import type { ReactNode } from "react";

type Props = {
  incident: Input["incidents"][number];
  index: number;
  labelY: number;
  visible: boolean;
  accent: string;
};
/** Fixed callouts retain separate identities even at coincident coordinates. */
export function GlobeIncidentLabel({
  incident,
  index,
  labelY,
  visible,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  return (
    <g
      data-incident-label={incident.id}
      opacity={visible ? 1 : atomic.opacity["45"]}
    >
      <FitText
        fit={{
          slotId: `incidents.${index}.ordinal`,
          fieldPath: ["incidents", index],
        }}
        text={String(index + 1)}
        x={616}
        y={labelY}
        width={25}
        fontSize={12}
        maxLines={1}
        color={accent}
        normalizeWhitespace
      />
      <FitText
        fit={{
          slotId: `incidents.${index}.label`,
          fieldPath: ["incidents", index, "label"],
        }}
        text={incident.label}
        x={650}
        y={labelY}
        width={260}
        fontSize={14}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
