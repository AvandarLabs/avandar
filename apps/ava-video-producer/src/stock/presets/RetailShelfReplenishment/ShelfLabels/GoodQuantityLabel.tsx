import { ShelfCheckedLabel } from "../ShelfCheckedLabel";
import { GoodQuantityText } from "./GoodQuantityText";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ReactNode } from "react";

type ParentProps = { input: Input; shelfQuantities: number[] };

type Props = {
  input: Readonly<ParentProps>["input"];
  shelfQuantities: Readonly<ParentProps>["shelfQuantities"];
  good: Readonly<ParentProps>["input"]["goods"][number];
  index: number;
};

/** Renders the good quantity label in authored paint order. */
export function GoodQuantityLabel(options: Readonly<Props>): ReactNode {
  return (
    <g key={options.good.id}>
      <ShelfCheckedLabel
        slotId={`goods.${options.index}.label`}
        text={options.good.label}
      />
      {options.input.showQuantityLabels ? (
        <GoodQuantityText
          index={options.index}
          goodId={options.good.id}
          quantity={options.shelfQuantities[options.index]}
        />
      ) : undefined}
    </g>
  );
}
