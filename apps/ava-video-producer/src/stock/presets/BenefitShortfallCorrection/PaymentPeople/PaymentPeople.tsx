import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PaymentPerson } from "./PaymentPerson";
import type { Input } from "../BenefitShortfallCorrection.schema";
import type { ReactNode } from "react";

type Props = { people: Input["people"]; accent: string };

/**
 * Who the payments are for, in the colour of the units received first, and
 * who makes them good, in the colour of the correction.
 */
export function PaymentPeople({ people, accent }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <PaymentPerson
        role="participant"
        label={people.participant}
        x={66}
        color={accent}
      />
      <PaymentPerson
        role="worker"
        label={people.worker}
        x={548}
        color={color.accentAlt}
      />
    </g>
  );
}
