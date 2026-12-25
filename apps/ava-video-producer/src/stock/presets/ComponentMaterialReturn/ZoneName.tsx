import { MaterialRouteMark } from "./MaterialRouteMark";
import { MATERIAL_WORDS } from "./materialWords.constants";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialBoard } from "./getMaterialBoardFromInput";
import type { ROUTE_CATEGORY_KEYS } from "./routeColors";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";

type Props = {
  board: MaterialBoard;
  input: Input;
  type: MaterialType;
  place: keyof MaterialBoard["middles"];
  /** The authored text that names it. */
  field: keyof Input["copy"];
  /** The route that ends there, if there is just one. */
  route?: keyof typeof ROUTE_CATEGORY_KEYS;
  width: number;
};

/** The mark of a place is as wide as its shortest names. */
const MARK_WIDTH = 28;

/** What a place on the bench is called, under the mark of its route. */
export function ZoneName({
  board: { floor, middles },
  input,
  type,
  place,
  field,
  route,
  width,
}: Readonly<Props>): ReactNode {
  const { mark, name } = MATERIAL_WORDS;
  return (
    <g data-zone-name={field}>
      {route ? (
        <MaterialRouteMark
          data-route-key={route}
          route={route}
          x={middles[place] - MARK_WIDTH / 2}
          y={floor + mark.drop}
          width={MARK_WIDTH}
          height={mark.height}
        />
      ) : undefined}
      <SceneLabel
        text={input.copy[field]}
        fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
        x={middles[place]}
        y={type.nameY}
        width={width}
        maxLines={name.maxLines}
        bottom={name.bottom}
        anchor="middle"
        type={type.name}
      />
    </g>
  );
}
