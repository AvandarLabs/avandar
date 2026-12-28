import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CargoShape } from "./cargoLook/CargoShape";
import { useCargoFaces } from "./cargoLook/useCargoFaces";
import { useCargoLine } from "./cargoLook/useCargoLine";
import { CargoParcelOrdinal } from "./CargoParcelOrdinal/CargoParcelOrdinal";
import { PARCEL } from "./cargoStage.constants";
import type { Input } from "./AidCargoModeHandoff.schema";
import type { ParcelPose } from "./getCargoSceneFromFrame";
import type { ReactNode } from "react";

const SYMBOLS: Record<Input["parcels"][number]["symbol"], string> = {
  grain: "M-9 0 V-10 M-9 -3 L-14 -8 M-9 -6 L-4 -11",
  blanket: "M-14 -10 H-4 V0 H-14 Z M-11 -10 V0",
  tool: "M-14 -1 L-7.5 -8.5 M-11 -12 L-4 -5",
};

const BOX = {
  x: -PARCEL.size / 2,
  y: -PARCEL.size / 2,
  width: PARCEL.size,
  height: PARCEL.size,
};

/** What the number has to stay inside of. */
const CONTAINER = {
  left: BOX.x,
  top: BOX.y,
  width: BOX.width,
  height: BOX.height,
};

type Props = {
  parcel: Input["parcels"][number];
  index: number;
  pose: ParcelPose;
  accent: string;
};

/** One parcel, with the number it keeps from the first deck to the last. */
export function CargoParcel({
  parcel,
  index,
  pose: { x, y, owner },
  accent,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { surface } = useCargoFaces();
  const strokeWidth = useCargoLine("parcel");
  const radius = scales.corner(corner.chip);
  return (
    <g
      data-parcel={parcel.id}
      data-owner={owner}
      data-x={x}
      data-y={y}
      transform={`translate(${x} ${y})`}
    >
      <SteadyRect
        {...BOX}
        rx={radius}
        fill={surface}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      <g data-symbol={parcel.symbol}>
        <CargoShape
          part="symbol"
          shape={{ kind: "path", d: SYMBOLS[parcel.symbol] }}
          color={accent}
        />
      </g>
      <CargoParcelOrdinal
        index={index}
        offset={{ x, y }}
        container={{ ...CONTAINER, radius, stroke: strokeWidth / 2 }}
      />
    </g>
  );
}
