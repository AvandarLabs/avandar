import { CounterRow } from "./CounterRow";
import { FoldedPaper } from "./FoldedPaper";
import { ShadedBoard } from "./ShadedBoard";
import type { Input } from "../FractionMaterialTranslation.schema";
import type { MaterialProps } from "./fractionMaterial.types";
import type { ReactNode } from "react";

type Props = MaterialProps & {
  material: Input["representations"][number]["material"];
};

const MATERIALS = {
  "folded-paper": FoldedPaper,
  counters: CounterRow,
  "shaded-board": ShadedBoard,
};

/** One material around its own middle, with its parts and their fills. */
export function FractionMaterial({
  material,
  ...props
}: Readonly<Props>): ReactNode {
  const Material = MATERIALS[material];
  return (
    <g data-material={material}>
      <Material {...props} />
    </g>
  );
}
