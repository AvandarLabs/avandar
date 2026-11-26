import { getMaterialItemsFromInput } from "./getMaterialItemsFromInput";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Numbered labels retain their explicit source, route and mass ownership. */
export function MaterialLegend({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      {getMaterialItemsFromInput(input).map((item, index) => {
        return (
          <g key={item.id} data-label-owner={index}>
            <SceneLabel slotId={`legend.${index}`} />
          </g>
        );
      })}
    </g>
  );
}
