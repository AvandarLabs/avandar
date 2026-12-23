import { UncertaintyText } from "./UncertaintyText";
import type { UncertaintyMoment } from "./getUncertaintyMomentFromMotion";
import type { UncertaintyLayout } from "./layout/getUncertaintyLayout";
import type { ReactNode } from "react";

type Props = {
  layout: UncertaintyLayout;
  moment: UncertaintyMoment;
  accent: string;
};

/** What the band is, once it has opened, and then how to read the picture. */
export function UncertaintyMeaning({
  layout,
  moment,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <g opacity={moment.settledOpacity}>
        <UncertaintyText text={layout.interval} color={accent} />
      </g>
      <g opacity={moment.isInterpreted ? 1 : 0}>
        <UncertaintyText text={layout.interpretation} />
      </g>
    </>
  );
}
