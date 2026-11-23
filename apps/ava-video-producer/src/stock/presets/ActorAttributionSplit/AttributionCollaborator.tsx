import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AttributionGeometry } from "./AttributionGeometry";
import { STAMP_CORNER } from "./attributionShape";
import { useAttributionTextSlots } from "./AttributionTextSlotsContext";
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
export function AttributionCollaborator({
  person,
  index,
  separation,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useAttributionTextSlots();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const y = AttributionGeometry.collaboratorY(index);
  return (
    <g data-collaborator={person.id}>
      <SketchedShape
        shape={{ ...AttributionGeometry.actorCircle, kind: "circle", cy: y }}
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
      <CheckedLabels slots={slots} ids={[`collaborators.${index}.label`]} />
      <g opacity={separation} transform={`translate(300 ${y - 30})`}>
        <StockRect
          width={AttributionGeometry.stamp.width}
          height={AttributionGeometry.stamp.height}
          rx={scales.corner(STAMP_CORNER)}
          fill={tokens.color.surface}
          stroke={accent}
        />
        <CheckedLabels slots={slots} ids={[`collaborators.${index}.account`]} />
      </g>
    </g>
  );
}
