import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Box = { x: number; y: number; width: number; height: number };
type Props = {
  fields: Input["fields"];
  original: Box;
  added: Box;
  radius: number;
  expansion: number;
};

function _getFit(
  field: keyof Input["fields"],
  box: Readonly<Box>,
  radius: number,
  isRough: boolean,
): TextFitHint {
  return {
    slotId: `fields.${field}`,
    fieldPath: ["fields", field],
    container: {
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      radius,
      stroke: 0.5,
    },
    unsupportedGeometry: isRough ? "rough-pill" : undefined,
  };
}

/** Fits each column label inside its header. */
export function EvolutionHeaderLabels({
  fields,
  original,
  added,
  radius,
  expansion,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const isRough = Boolean(sketch.box.roughness);
  return (
    <>
      <LabelSlots
        labels={[[fields.existingLabel, original.x + 310, 162, 195, 12, 3]]}
        fits={[_getFit("existingLabel", original, radius, isRough)]}
      />
      <g opacity={expansion}>
        {/* The label holds its position while the added field unfolds. */}
        <LabelSlots
          labels={[[fields.addedLabel, original.x + 535, 162, 230, 12, 3]]}
          fits={[_getFit("addedLabel", added, 0, isRough)]}
        />
      </g>
    </>
  );
}
