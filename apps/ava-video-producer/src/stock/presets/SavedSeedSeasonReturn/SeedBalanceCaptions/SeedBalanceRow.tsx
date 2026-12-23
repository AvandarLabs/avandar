import { SeedCaptionGroup } from "../SeedCaptionGroup";
import type { SlotWitness } from "../../../textFit/measureSlotForPaint";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  name: string;
  nameFit: TextFitHint;
  witnesses: readonly SlotWitness[];
  x: number;
  quantity: string;
  quantityFit: TextFitHint;
  showQuantities: boolean;
};

/** Paints a name and optional quantity for SeedBalanceCaptions. */
export function SeedBalanceRow(options: Readonly<Props>): ReactNode {
  const { name, nameFit, witnesses, x, quantity, quantityFit, showQuantities } =
    options;
  return (
    <g>
      <SeedCaptionGroup
        captions={[
          { label: [name, x, 450, 200, 14, 4], fit: nameFit, witnesses },
        ]}
      />
      {showQuantities ? (
        <SeedCaptionGroup
          captions={[
            { label: [quantity, x, 535, 200, 14, 3], fit: quantityFit },
          ]}
        />
      ) : undefined}
    </g>
  );
}
