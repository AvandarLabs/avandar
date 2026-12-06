import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ActorAccountStamp } from "./ActorAccountStamp";
import type { Input } from "./ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type Props = {
  person: Input["collaborators"][number];
  index: number;
  input: Input;
  separation: number;
  accent: string;
};
/** A fictional actor retains its identity beside its assigned account stamp. */
export function AttributionCollaborator(props: Readonly<Props>): ReactNode {
  const { person, index, input, separation, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const y = 170 + index * 160;
  const accountIndex = input.accounts.findIndex(
    propEq("id", person.individualAccountId),
  );
  return (
    <g data-collaborator={person.id}>
      <SketchedShape
        shape={{ kind: "circle", cx: 85, cy: y, r: 18 }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <SketchedShape
        shape={{
          kind: "path",
          d: `M65 ${y + 50} V${y + 30} Q85 ${y + 10} 105 ${y + 30} V${y + 50}`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
      <LabelSlots
        fits={[_getNameFit(index)]}
        labels={[[person.label, 45, y + 67, 225, 12, 3]]}
      />
      <g opacity={separation} transform={`translate(300 ${y - 30})`}>
        <ActorAccountStamp
          canvasOffset={{ x: 300, y: y - 30 }}
          label={input.accounts[accountIndex].label}
          accountIndex={accountIndex}
          slotId={`collaborators.${index}.account`}
          strokeColor={accent}
        />
      </g>
    </g>
  );
}

function _getNameFit(index: number) {
  return {
    slotId: `collaborators.${index}.label`,
    fieldPath: ["collaborators", index, "label"],
  };
}
