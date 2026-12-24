import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CargoShape } from "../cargoLook/CargoShape";
import { useCargoFaces } from "../cargoLook/useCargoFaces";
import { useCargoLine } from "../cargoLook/useCargoLine";
import { PARCEL, RAIL_Y } from "../cargoStage.constants";
import type { HoistLine } from "../getCargoSceneFromFrame";
import type { ReactNode } from "react";

const TROLLEY = `M-8 ${RAIL_Y - 4} H8 V${RAIL_Y + 4} H-8 Z`;
/** Where a line starts, at the lower edge of its trolley. */
const LINE_TOP = RAIL_Y + 4;

type Props = {
  /** The ID of the parcel it holds. */
  id: string;
  line: HoistLine;
};

/** The line of one parcel, with a bar that holds the parcel by its top. */
export function HoistParcelLine({
  id,
  line: { x, y, length },
}: Readonly<Props>): ReactNode {
  const { inactive } = GraphicThemeHooks.useGraphicTokens().color;
  const { surface } = useCargoFaces();
  // The bar lies right on the outline of the parcel.
  const contact = (useCargoLine("parcel") + useCargoLine("equipment")) / 2;
  const parcelTop = y - PARCEL.size / 2 - contact;
  const barY = LINE_TOP + length * (parcelTop - LINE_TOP);
  return (
    <g data-hoist-line={id} transform={`translate(${x} 0)`}>
      <CargoShape
        part="equipment"
        shape={{ kind: "path", d: `M0 ${LINE_TOP} V${barY} M-12 ${barY} H12` }}
        color={inactive}
      />
      <CargoShape
        part="equipment"
        shape={{ kind: "path", d: TROLLEY }}
        fill={surface}
        color={inactive}
      />
    </g>
  );
}
