import { getMaterialItemsFromInput } from "../getMaterialItemsFromInput";
import { MaterialPart } from "./MaterialPart";
import type { Input } from "../ComponentMaterialReturn.schema";
import type { MaterialBoard } from "../getMaterialBoardFromInput";
import type { MaterialScene } from "../getMaterialSceneFromFrame";
import type { MaterialType } from "../useMaterialType";
import type { ReactNode } from "react";

type Props = {
  board: MaterialBoard;
  input: Input;
  scene: MaterialScene;
  type: MaterialType;
};

/** Every part once, at the only place it has on this frame. */
export function MaterialParts({
  board,
  input,
  scene,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {getMaterialItemsFromInput(input).map((item, index) => {
        const fieldPath =
          item.origin === "replacement"
            ? ["replacementInputs", index - input.parts.length]
            : ["parts", index];
        return (
          <MaterialPart
            key={item.id}
            {...{ item, index, fieldPath, type }}
            point={scene.parts[index]}
            size={board.part}
            unit={input.copy.unit}
          />
        );
      })}
    </g>
  );
}
