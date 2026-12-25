import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { INSTALLATION_CATEGORIES } from "../installationColors";
import { ShadePattern } from "../ShadePattern";
import type { Input } from "../StreetShadeInstallation.schema";
import type { KeyRoom } from "./useKeyRooms";
import type { ReactNode } from "react";

type Props = { input: Input; room: KeyRoom };

const { indent } = SHADE_PLACES.keys;
const SWATCH = 14;

/** One installation with the color of its strip, and its stage if asked. */
export function ShadeKey({
  input: { installations, copy, decision },
  room: { index, y, name, nameX, stage, stageX },
}: Readonly<Props>): ReactNode {
  const { categorical } = GraphicThemeHooks.useGraphicTokens().color;
  const slot = `installations.${index}`;
  return (
    <g data-label-owner={installations[index].id}>
      <rect
        data-installation-key={index}
        {...{ x: nameX, y: y + 2, width: SWATCH, height: SWATCH }}
        fill={categorical[INSTALLATION_CATEGORIES[index]]}
      />
      <LabelInRoom
        {...name}
        text={installations[index].label}
        x={nameX + indent}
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
            x={stageX + indent}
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
