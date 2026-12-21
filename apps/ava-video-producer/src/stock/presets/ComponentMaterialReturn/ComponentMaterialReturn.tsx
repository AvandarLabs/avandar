import { getMaterialBalanceFromInput } from "./getMaterialBalanceFromInput";
import { MaterialBoundary } from "./MaterialBoundary/MaterialBoundary";
import { MaterialLegend } from "./MaterialLegend";
import { MaterialMassEquation } from "./MaterialMassEquation";
import { MaterialOperator } from "./MaterialOperator";
import { MaterialParts } from "./MaterialParts/MaterialParts";
import { MaterialQuantities } from "./MaterialQuantities";
import { SceneLabel } from "./SceneLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { ReactNode } from "react";

const ACTOR_FIT = {
  slotId: "decision.actorLabel",
  fieldPath: ["decision", "actorLabel"],
};
const ACTION_FIT = {
  slotId: "decision.actionLabel",
  fieldPath: ["decision", "actionLabel"],
};

const DISCLAIMER_FIT = {
  slotId: "copy.disclaimer",
  fieldPath: ["copy", "disclaimer"],
};

/** Explicit content joins the shared stock frame contract. */
export type Props = GraphicProps & { input: Input };
/**
 * Identifiable parts follow declared routes and replacements join the output.
 */
export function ComponentMaterialReturn(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const balance = getMaterialBalanceFromInput(input);
  const { assembled } = balance;
  return (
    <g>
      <SceneLabel
        text={input.decision.actorLabel}
        fit={ACTOR_FIT}
        x={45}
        y={34}
        width={400}
      />
      <SceneLabel
        text={input.decision.actionLabel}
        fit={ACTION_FIT}
        x={500}
        y={34}
        width={410}
      />
      <MaterialBoundary input={input} frame={frame} assembled={assembled} />
      <MaterialParts input={input} frame={frame} />
      <MaterialOperator input={input} frame={frame} accent={accent} />
      <MaterialLegend input={input} />
      <MaterialQuantities input={input} frame={frame} assembled={assembled} />
      <MaterialMassEquation input={input} balance={balance} />
      <SceneLabel
        text={input.copy.disclaimer}
        fit={DISCLAIMER_FIT}
        x={45}
        y={590}
        width={865}
        lines={1}
      />
    </g>
  );
}
