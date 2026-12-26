import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HABITAT_PLACES } from "../habitatPlaces.constants";
import { LandAmount } from "../LandAmount";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { HabitatType } from "../useHabitatType";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  index: number;
  patch: Input["patches"][number];
  type: HabitatType;
  unit: string;
};

/** How far the handles of a quarter of an ellipse reach along its box. */
const HANDLE = 0.5523;
const WIDTH = 200;
const LABEL = { y: 146, bottom: 192 };
const AMOUNT_Y = 210;

/** An ellipse as four curves, from its left end around to it. */
function _getEllipsePath(x: number): string {
  const { y, radiusX, radiusY } = HABITAT_PLACES.patch;
  const [left, right] = [x - radiusX, x + radiusX];
  const [top, bottom] = [y - radiusY, y + radiusY];
  const [dx, dy] = [radiusX * HANDLE, radiusY * HANDLE];
  return [
    `M ${left} ${y}`,
    `C ${left} ${y - dy} ${x - dx} ${top} ${x} ${top}`,
    `C ${x + dx} ${top} ${right} ${y - dy} ${right} ${y}`,
    `C ${right} ${y + dy} ${x + dx} ${bottom} ${x} ${bottom}`,
    `C ${x - dx} ${bottom} ${left} ${y + dy} ${left} ${y} Z`,
  ].join(" ");
}

/** One patch of habitat, under its name and its area. */
export function HabitatPatch({
  accent,
  index,
  patch,
  type,
  unit,
}: Readonly<Props>): ReactNode {
  const { alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const field = ["patches", String(index)];
  const owner = field.join(".");
  const { x, labelX } = HABITAT_PLACES.patches[index];
  return (
    <>
      <g data-habitat-patch={patch.id}>
        <SteadyShape
          shape={{ kind: "path", d: _getEllipsePath(x) }}
          profile={sketch.shape}
          fill={accent}
          fillOpacity={alpha.ghost}
          stroke={accent}
          strokeWidth={useCappedStroke("hairline")}
        />
      </g>
      <LowLabel
        {...LABEL}
        x={labelX}
        width={WIDTH}
        text={patch.label}
        type={type.label}
        fit={{ slotId: `${owner}.label`, fieldPath: [...field, "label"] }}
      />
      <LandAmount
        {...{ owner, unit }}
        fieldPath={[...field, "areaHa"]}
        amount={String(patch.areaHa)}
        unitField="areaUnit"
        x={labelX}
        y={AMOUNT_Y}
        width={WIDTH}
        type={type.amount}
      />
    </>
  );
}
