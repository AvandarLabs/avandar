import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CargoShape } from "../cargoLook/CargoShape";
import { useCargoFaces } from "../cargoLook/useCargoFaces";
import type { ReactNode } from "react";

const HULL = "M-131 -15 H103 L80 20 H-106 Z M-123 -15 V-46 H-98 V-15";
const WAVES =
  "M-136 30 Q-106 20 -76 30 Q-46 40 -16 30 Q14 20 44 30 Q74 40 104 30";

type Props = { accent: string };

/** A boat with its cabin behind a deck for the whole load, and its water. */
export function Boat({ accent }: Readonly<Props>): ReactNode {
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  const { surface } = useCargoFaces();
  return (
    <>
      <CargoShape
        part="carrier"
        shape={{ kind: "path", d: HULL }}
        fill={surface}
        color={accent}
      />
      <CargoShape
        part="water"
        shape={{ kind: "path", d: WAVES }}
        color={accentAlt}
      />
    </>
  );
}
