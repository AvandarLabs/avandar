import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { AreaSiteOrdinal } from "./AreaSiteOrdinal";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = {
  site: Input["sites"][number];
  index: number;
  input: Input;
  accent: string;
  radius: number;
};
/** A fixed site key binds its circle to the complete source label and value. */
export function AreaSiteLabels({
  site,
  index,
  input,
  accent,
  radius,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <LabelSlots
        labels={[
          [`${index + 1} · ${site.label}`, 516, 171 + index * 68, 396, 14, 2],
          [
            `${site.value} ${input.unitLabel}`,
            516,
            210 + index * 68,
            396,
            12,
            2,
          ],
        ]}
        fits={[
          {
            slotId: `sites.${index}.label`,
            fieldPath: ["sites", index, "label"],
          },
          {
            slotId: `sites.${index}.value`,
            fieldPath: ["sites", index, "value"],
          },
        ]}
      />
      <AreaSiteOrdinal {...{ site, index, accent, radius }} />
    </g>
  );
}
