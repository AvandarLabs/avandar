import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { INSTALLATION_CATEGORIES } from "../installationColors";
import { ShadePattern } from "../ShadePattern";
import type { Input } from "../StreetShadeInstallation.schema";
import type { LabelStackRoom } from "../useLabelStacks/getLabelStackRooms";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  y: number;
  name: LabelStackRoom;
  /** The room for the word of the stage, where this line is to show it. */
  stage?: LabelStackRoom;
};

const { x, stageX } = SHADE_PLACES.keys;
const INDENT = 22;
const SWATCH = 14;

/** One installation with the color of its strip, and its stage if asked. */
export function ShadeKey({
  input: { installations, copy, decision },
  index,
  y,
  name,
  stage,
}: Readonly<Props>): ReactNode {
  const { categorical } = GraphicThemeHooks.useGraphicTokens().color;
  const slot = `installations.${index}`;
  return (
    <g data-label-owner={installations[index].id}>
      <rect
        data-installation-key={index}
        {...{ x, y: y + 2, width: SWATCH, height: SWATCH }}
        fill={categorical[INSTALLATION_CATEGORIES[index]]}
      />
      <LabelInRoom
        {...name}
        text={installations[index].label}
        x={x + INDENT}
        fit={{
          slotId: `${slot}.label`,
          fieldPath: ["installations", index, "label"],
        }}
      />
      {stage ? (
        <>
          <ShadePattern kind={decision.stage} x={stageX} baseline={stage.y} />
          <LabelInRoom
            {...stage}
            text={copy[decision.stage]}
            x={stageX + INDENT}
            fit={{
              slotId: `${slot}.stage`,
              fieldPath: ["copy", decision.stage],
            }}
          />
        </>
      ) : undefined}
    </g>
  );
}
