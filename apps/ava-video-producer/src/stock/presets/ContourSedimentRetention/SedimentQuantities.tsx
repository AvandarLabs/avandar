import { QUANTITY_COPY } from "./ContourLabel/contourCopy.constants";
import { ContourLabel } from "./ContourLabel/ContourLabel";
import { SedimentQuantityTerm } from "./SedimentQuantityTerm";
import type { Input } from "./ContourSedimentRetention.schema";
import type { SedimentScene } from "./sedimentScene/getSedimentSceneFromFrame";
import type { ReactNode } from "react";

type Props = { input: Input; scene: SedimentScene };

const BALANCE_FIELD = ["sediment"];

/** The three masses in one line, once each has been shown on its own. */
function _renderBalance({ sediment, copy }: Readonly<Input>): ReactNode {
  const { mobilizedKg, retainedKg } = sediment;
  const exportedKg = mobilizedKg - retainedKg;
  return (
    <g data-exported="quantity" data-quantity={exportedKg}>
      <ContourLabel
        slotId="sediment.balance"
        fieldPath={BALANCE_FIELD}
        text={`${mobilizedKg} = ${retainedKg} + ${exportedKg} ${copy.unit}`}
        place={QUANTITY_COPY.balance}
      />
    </g>
  );
}

/**
 * The incoming mass, then each destination once its sediment is there, then
 * the balance of all three.
 */
export function SedimentQuantities({
  input,
  scene: { isRetainedShown, isExportedShown, isBalanceShown },
}: Readonly<Props>): ReactNode {
  const { sediment, copy } = input;
  const { mobilizedKg, retainedKg } = sediment;
  const [incomingX, retainedX, exportedX] = QUANTITY_COPY.columns;
  return (
    <g>
      <SedimentQuantityTerm
        term="mobilized"
        value={mobilizedKg}
        copy={copy}
        x={incomingX}
      />
      {isRetainedShown ? (
        <SedimentQuantityTerm
          term="retained"
          value={retainedKg}
          copy={copy}
          x={retainedX}
        />
      ) : undefined}
      {isExportedShown ? (
        <SedimentQuantityTerm
          term="exported"
          value={mobilizedKg - retainedKg}
          copy={copy}
          x={exportedX}
        />
      ) : undefined}
      {isBalanceShown ? _renderBalance(input) : undefined}
      <ContourLabel
        slotId="copy.disclaimer"
        text={copy.disclaimer}
        place={QUANTITY_COPY.disclaimer}
      />
    </g>
  );
}
