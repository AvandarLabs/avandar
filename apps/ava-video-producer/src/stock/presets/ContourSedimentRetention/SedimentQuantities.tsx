import { SceneLabel } from "./SceneLabel";
import { SedimentQuantityTerms } from "./SedimentQuantityTerms/SedimentQuantityTerms";
import type { Input } from "./ContourSedimentRetention.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Both destinations retain their common incoming-mass denominator. */
export function SedimentQuantities({ input }: Readonly<Props>): ReactNode {
  const exported = input.sediment.mobilizedKg - input.sediment.retainedKg;
  return (
    <g>
      <SedimentQuantityTerms />
      <g data-exported="quantity" data-quantity={exported}>
        <SceneLabel slotId="sediment.balance" />
      </g>
      <SceneLabel slotId="copy.disclaimer" />
    </g>
  );
}
