import { useMemo } from "react";
import { QUANTITY_COPY } from "../ContourLabel/contourCopy.constants";
import { ContourLabel } from "../ContourLabel/ContourLabel";
import {
  SedimentQuantityTerm,
  type QuantityRows,
} from "../SedimentQuantityTerm";
import { SedimentBalance } from "./SedimentBalance";
import type { Input } from "../ContourSedimentRetention.schema";
import type { SedimentScene } from "../sedimentScene/getSedimentSceneFromFrame";
import type { ReactNode } from "react";

type Props = { input: Input; scene: SedimentScene };

function _getRowsFromInput({
  sediment: { mobilizedKg, retainedKg },
  copy,
}: Readonly<Pick<Input, "sediment" | "copy">>): QuantityRows {
  const masses = [mobilizedKg, retainedKg, mobilizedKg - retainedKg];
  return {
    terms: [copy.mobilized, copy.retained, copy.exported],
    amounts: masses.map((kg) => {
      return `${kg} ${copy.unit}`;
    }),
  };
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
  const rows = useMemo(() => {
    return _getRowsFromInput({ sediment, copy });
  }, [sediment, copy]);
  const columns = [
    { term: "mobilized", value: mobilizedKg, isShown: true },
    { term: "retained", value: retainedKg, isShown: isRetainedShown },
    {
      term: "exported",
      value: mobilizedKg - retainedKg,
      isShown: isExportedShown,
    },
  ] as const;
  return (
    <g>
      {columns.map(({ term, value, isShown }, index) => {
        return isShown ? (
          <SedimentQuantityTerm
            key={term}
            term={term}
            value={value}
            copy={copy}
            rows={rows}
            x={QUANTITY_COPY.columns[index]}
          />
        ) : undefined;
      })}
      {isBalanceShown ? (
        <SedimentBalance sediment={sediment} copy={copy} />
      ) : undefined}
      <ContourLabel
        slotId="copy.disclaimer"
        text={copy.disclaimer}
        place={QUANTITY_COPY.disclaimer}
      />
    </g>
  );
}
