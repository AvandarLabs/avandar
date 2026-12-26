import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getEquationY } from "./legendPlaceHelpers";
import { MATERIAL_CUES } from "./materialCues.constants";
import { getEquationText } from "./materialTextHelpers";
import { MATERIAL_WORDS } from "./materialWords.constants";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; type: MaterialType };

const EQUATION_FIT = {
  slotId: "massEquation",
  fieldPath: ["copy", "unit"],
};

/** The balance of both inputs and all destinations, once nothing moves. */
export function MaterialMassEquation({
  input,
  frame,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn
      frame={frame}
      cue={MATERIAL_CUES.close}
      last={MATERIAL_CUES.settled}
      step="exit"
    >
      <SceneLabel
        y={getEquationY(input.parts.length + input.replacementInputs.length)}
        bottom={MATERIAL_WORDS.equation.bottom}
        text={getEquationText(input)}
        fit={EQUATION_FIT}
        x={MATERIAL_WORDS.left}
        width={MATERIAL_WORDS.width}
        maxLines={1}
        type={type.equation}
      />
    </CueFadeIn>
  );
}
