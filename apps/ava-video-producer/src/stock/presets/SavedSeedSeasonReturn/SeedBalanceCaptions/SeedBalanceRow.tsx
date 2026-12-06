import { SeedCaptionGroup } from "../SeedCaptionGroup";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

/** Supplies the two fitted labels and their horizontal position. */
export type BalanceRowData = {
  name: string;
  nameFit: TextFitHint;
  x: number;
  quantity: string;
  quantityFit: TextFitHint;
  showQuantities: boolean;
};

/** Paints the name and optional quantity for one seasonal accounting row. */
export function SeedBalanceRow(options: Readonly<BalanceRowData>): ReactNode {
  const { name, nameFit, x, quantity, quantityFit, showQuantities } = options;
  return (
    <g>
      <SeedCaptionGroup
        labels={[[name, x, 450, 200, 14, 4]]}
        fits={[nameFit]}
      />
      {showQuantities ? (
        <SeedCaptionGroup
          labels={[[quantity, x, 535, 200, 14, 3]]}
          fits={[quantityFit]}
        />
      ) : undefined}
    </g>
  );
}
