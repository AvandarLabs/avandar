import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import { CargoParcelOrdinal } from "../CargoParcelOrdinal/CargoParcelOrdinal";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../AidCargoModeHandoff.schema";
import type { CargoParcelSymbolsValue } from "../CargoParcel";
import type { getCargoPositionFromInputAndFrame } from "../getCargoPositionFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  parcel: Input["parcels"][number];
  position: ReturnType<typeof getCargoPositionFromInputAndFrame>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  accent: string;
  symbols: CargoParcelSymbolsValue;
  parcelIndex: number;
};

function _getOrdinalContainer({
  box,
  radius,
  strokeWidth,
}: Readonly<{
  box: { x: number; y: number; width: number; height: number };
  radius: number;
  strokeWidth: number;
}>) {
  return {
    left: box.x,
    top: box.y,
    width: box.width,
    height: box.height,
    radius,
    stroke: strokeWidth / 2,
  };
}

/** Renders the parcel with authored geometry. */
export function CargoParcelBody({
  parcel,
  position,
  scales,
  tokens,
  accent,
  symbols: SYMBOLS,
  parcelIndex,
}: Readonly<Props>): ReactNode {
  const box = { x: -18, y: -18, width: 36, height: 36 };
  const radius = scales.corner(tokens.corner.chip);
  const strokeWidth = scales.stroke(tokens.stroke.default);
  return (
    <g
      data-parcel={parcel.id}
      data-owner={position.owner}
      data-x={position.x}
      data-y={position.y}
      transform={`translate(${position.x} ${position.y})`}
    >
      <StockRect
        {...box}
        rx={radius}
        fill={tokens.color.surface}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      <SketchedShape
        shape={{ kind: "path", d: SYMBOLS[parcel.symbol] }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
      />
      <CargoParcelOrdinal
        tokens={tokens}
        parcelIndex={parcelIndex}
        offset={position}
        container={_getOrdinalContainer({ box, radius, strokeWidth })}
      />
    </g>
  );
}
