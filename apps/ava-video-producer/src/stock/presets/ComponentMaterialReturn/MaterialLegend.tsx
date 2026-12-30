import { getMaterialItemsFromInput } from "./getMaterialItemsFromInput";
import { getLegendPlace } from "./legendPlaceHelpers";
import { MaterialRouteMark } from "./MaterialRouteMark";
import { getLegendText, getMassText } from "./materialTextHelpers";
import { MATERIAL_WORDS } from "./materialWords.constants";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";

type Props = { input: Input; type: MaterialType };

/**
 * The name of each part behind its number and the mark of its route. A mass
 * that has no room on the part itself stands behind the name.
 */
export function MaterialLegend({ input, type }: Readonly<Props>): ReactNode {
  const { legend, mark } = MATERIAL_WORDS;
  const items = getMaterialItemsFromInput(input);
  const unit = input.copy.unit;
  return (
    <g>
      {items.map(({ id, label, massKg, origin, route }, index) => {
        const source =
          origin === "replacement"
            ? ["replacementInputs", index - input.parts.length]
            : ["parts", index];
        const { x, y, bottom } = getLegendPlace({
          index,
          numItems: items.length,
        });
        const mass = type.partMass ? undefined : getMassText({ massKg, unit });
        return (
          <g key={id} data-label-owner={index}>
            <MaterialRouteMark
              data-legend-mark={index}
              route={route}
              x={x}
              y={y + type.legend.drop / 2 - 6}
              width={mark.width}
              height={mark.height}
            />
            <SceneLabel
              text={getLegendText({ index, label, mass })}
              fit={{
                slotId: `parts.${index}.legend`,
                fieldPath: [...source, "label"],
              }}
              x={x + mark.step}
              y={y}
              width={legend.columnWidth}
              bottom={bottom}
              maxLines={3}
              type={type.legend}
            />
          </g>
        );
      })}
    </g>
  );
}
