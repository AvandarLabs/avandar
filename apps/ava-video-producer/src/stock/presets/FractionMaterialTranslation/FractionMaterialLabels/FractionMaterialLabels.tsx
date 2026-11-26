import { FractionCheckedLabel } from "../FractionCheckedLabel";
import type { Input } from "../FractionMaterialTranslation.schema";
import type { ReactNode } from "react";

type Props = {
  index: number;
  input: Input;
  x: number;
};
/** Displays the selected material and optional fraction notation. */
export function FractionMaterialLabels({
  index,
  input,
  x,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <FractionCheckedLabel
        slotId={`representations.${index}.materialLabel`}
        x={x}
      />
      {input.showFractionNotation ? (
        <FractionCheckedLabel
          slotId={`representations.${index}.fractionNotation`}
          x={x}
        />
      ) : undefined}
    </>
  );
}
