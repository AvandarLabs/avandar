import { MaterialRouteMark } from "./MaterialRouteMark";
import { MATERIAL_WORDS } from "./materialWords.constants";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";

type Props = {
  /** The routes into the output, which no zone is named after. */
  route: "reuse" | "repair";
  input: Input;
  type: MaterialType;
  x: number;
};

/** The mark of a route over the bench, and its name behind it. */
export function RouteKey({
  route,
  input,
  type,
  x,
}: Readonly<Props>): ReactNode {
  const { heading, key, mark } = MATERIAL_WORDS;
  return (
    <g>
      <MaterialRouteMark
        data-route-key={route}
        route={route}
        x={x}
        y={key.y + type.name.drop / 2 - 6}
        width={mark.width}
        height={mark.height}
      />
      <SceneLabel
        text={input.copy[route]}
        fit={{ slotId: `copy.${route}`, fieldPath: ["copy", route] }}
        x={x + mark.step}
        y={key.y}
        width={heading.columnWidth - mark.step}
        maxLines={2}
        bottom={key.bottom}
        type={type.name}
      />
    </g>
  );
}
